# Contrat — Cycle de vie du séjour

**Feature** : `008-controle-ha-depuis-lcd` | **Version** : 1.0.0

Départ anticipé, prolongation, déplacement : trois écritures qui changent la
fenêtre d'accès. Une seule fonction recalcule ; le jeton ne change jamais.

---

## `POST /api/sejours/cloturer` — départ anticipé

**Corps**

```json
{ "reservationId": "…uuid…", "motif": "voyageur", "ref": "CLOT-1712345678" }
```

| Champ | Requis | Note |
|---|---|---|
| `reservationId` | oui | séjour concerné |
| `motif` | oui | `voyageur` ou `gestionnaire` |
| `ref` | oui | idempotence |

**Effets, dans l'ordre**

1. écrire `clotures_sejour(fin_reelle = maintenant, acteur, motif)` ;
2. passer la réservation à `terminee` ;
3. révoquer les accès serrure actifs de la réservation ;
4. journaliser une ligne d'audit.

**Réponse 200**

```json
{ "outcome": "cloture", "finReelle": "2026-12-02T14:00:00Z", "accesRevoques": 1 }
```

| Cas | Réponse |
|---|---|
| clôture rejouée (< 24 h) | `200 { "outcome": "deja_cloture" }` |
| réservation déjà `annulee` | `409 sejour_annule` |
| réservation déjà `terminee` | `200 { "outcome": "deja_termine" }` |
| séjour pas encore commencé | `409 hors_fenetre` — on annule, on ne clôture pas |

**Règle** : la clôture d'un séjour non commencé est une erreur d'usage. Le bon
geste est l'annulation.

---

## `POST /api/sejours/prolonger` — extension

**Corps**

```json
{ "reservationId": "…uuid…", "nouvelleFin": "AAAA-MM-JJ", "ref": "PROLONG-1712345678" }
```

Le voyageur peut appeler la route avec son jeton (`?t=`) et n'a alors que
`nouvelleFin` à fournir ; `reservationId` est porté par le jeton. Un membre du
staff fournit les deux identifiants.

**Propriété de la décision**

La prolongation est **automatique** : aucune validation humaine si les nuits
sont libres. Le voyageur n'attend pas pour rester une nuit de plus.

La seule chose qui la refuse est un **blocage**. Un blocage posé par un
gestionnaire (travaux, entretien) ou importé d'une OTA prime sur la demande du
voyageur : c'est du temps déjà réservé à autre chose.

**Contrôles, dans l'ordre**

1. la réservation existe et n'est ni `annulee` ni `terminee` ;
2. `valideA` n'est pas passé (séjour en cours ou à venir) ;
3. les nuits ajoutées sont libres : anti-chevauchement séjours **et**
   **blocages**, même contrôle que `validerDeplacement` ;
4. un blocage présent (`manuel` ou `import-ics`) → `409 blocage`, **aucune écriture** ;
5. un extra `depart-tardif` **non facturé** est refusé (la prolongation le
   remplace) ; un extra **déjà facturé** est déduit du montant, jamais cumulé ;
6. après `valideA`, refus `409 sejour_termine` : il faut une nouvelle
   réservation.

**Prérequis levé** : la pose et le retrait d'un blocage manuel sont livrés
(`POST /api/blocages`, `DELETE /api/blocages/{id}`, écran de planning) ; un
blocage `import-ics` reste retiré par son flux seulement. Sans cette capacité,
la règle « automatique sauf blocage » n'aurait pas de garde-fou actionnable
(US6 bis).

**Prix — trois politiques, choisies par logement**

| `prolongation_politique` | Montant ajouté |
|---|---|
| `grille_courante` (défaut) | somme des `tarifs.prixCentimes` des dates ajoutées |
| `pleine_nuit` | `(reservation.montantCentimes / nuits_origine) × nuits_ajoutees` |
| `degressif` | somme des `tarifs` des dates × `(1 − remise_bp / 10000)` |

Le prix est **calculé avant écriture**, puis renvoyé dans la réponse de
prévisualisation. Le voyageur voit le montant et la politique du logement, et
valide explicitement. Un refus n'écrit rien.

Une date sans prix `tarifs` → `400 prix_indisponible`. On ne reporte pas le
prix d'une autre date : une prolongation en pleine saison ne se facture pas au
prix d'une nuit creuse.

**Effet** : `reservations.fin = nouvelleFin` ; les codes de serrure encore
actifs voient leur `valideA` étendu à la nouvelle fin (`accesEtendus`) ; la
fenêtre n'étant pas stockée, elle suit immédiatement. Le montant de la
prolongation est calculé, renvoyé et audité — sa **facturation** (encaissement)
reste hors périmètre de la v2 et n'écrit pas `montantCentimes`.

**Réponse de prévisualisation** (`POST /api/sejours/prolonger?apercu=1`)

```json
{
  "apercu": true,
  "politique": "grille_courante",
  "nuits": 2,
  "montantAjouteCentimes": 24000,
  "creditDepartTardifCentimes": 0,
  "extrasRemplaces": 0,
  "detail": [{ "date": "2026-12-06", "prixCentimes": 12000 }]
}
```

L'aperçu n'écrit **rien** : ni dates, ni codes, ni extras.

**Réponse 200**

```json
{ "outcome": "prolonge", "ancienneFin": "2026-12-05", "nouvelleFin": "2026-12-07" }
```

| Cas | Réponse |
|---|---|
| nuit occupée | `409 chevauchement`, aucune écriture |
| date sans prix | `400 prix_indisponible`, aucune écriture |
| nuit bloquée (OTA ou manuelle) | `409 blocage`, aucune écriture |
| `valideA` dépassé | `409 sejour_termine` — nouvelle réservation requise |
| séjour annulé | `409 sejour_annule` |
| rejoué (< 24 h) | `200 { "outcome": "deja_prolonge" }` |

---

## `POST /api/sejours/deplacer` — correctif du cas d'usage existant

`deplacer-reservation` écrit de nouvelles dates. La fenêtre étant dérivée, il
n'y a rien à recalculer côté voyageur — mais il faut vérifier que rien d'autre
ne dépend des anciennes dates :

| Dépendance aux dates | Effet attendu |
|---|---|
| Accès serrure | révoqué (il portait l'ancienne fenêtre), puis reposé à J-7 sur les nouvelles dates |
| Extra `depart-tardif` facturé | signalé, à revalider |
| Messages planifiés (J-7, J-1) | recalculés depuis les nouvelles dates (ils ne sont pas stockés) |
| Jeton voyageur | **inchangé** |

**État livré** : le déplacement révoque les accès actifs ; les messages datés
suivent puisque leur date de déclenchement est recalculée depuis la réservation
(`declenchementsDu`) ; le jeton ne bouge pas. Le test
`tests/application/deplacer-reservation-messages.test.ts` le prouve.

---

## Blocage — qui peut poser

| Acteur | Portée | Retrait |
|---|---|---|
| Administrateur | tous les logements du tenant | tout blocage `manuel` |
| Gestionnaire (alias `operateur`) | son périmètre | ses blocages, et ceux de son périmètre |
| Propriétaire | logements liés par `logement_proprietaires` (statut actif, dates valides) | ses propres blocages |
| Voyageur | aucun | — |

Un blocage `import-ics` n'est jamais retiré à la main : il disparaît quand son
flux le retire. Tenter de le retirer renvoie `409 source_ota`.

Un blocage sans motif est accepté mais déconseillé : le voyageur verra
« indisponible » sans explication, ce qui génère un appel au support.

## Règle commune

| Événement | Fenêtre | Jeton | Accès serrure |
|---|---|---|---|
| Clôturer un séjour | raccourcie à `fin_reelle` | inchangé | révoqués |
| Prolonger un séjour | allongée | inchangé | `valideA` étendu |
| Déplacer un séjour | recalculée | inchangé | révoqués à la main, reposés à J-7 |
| Annuler un séjour | supprimée | inchangé | révoqués |

Routes : `POST /api/sejours/cloturer` pour clôturer, `POST
/api/sejours/prolonger` pour prolonger, et l'action de planning pour déplacer.

**Le jeton ne change jamais. La fenêtre change toujours.** C'est ce qui rend les
quatre cas tenables avec un seul mécanisme.

---

## Interdictions

- Jamais de prolongation au-delà d'un `valideA` passé.
- Jamais de clôture sans acteur tracé.
- Jamais de double facturation (départ tardif + prolongation).
- Jamais de réémission de jeton pour changer une fenêtre.
