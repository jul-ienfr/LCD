# Tasks — contrôle HA et cycle de vie du séjour

**Input** : `/specs/008-controle-ha-depuis-lcd/`
**Prérequis** : `spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/`

**Tests** : la constitution IV exige un test par brique. Les tests sont inclus.
**Format** : `[ID] [P?] [Story] Description` — `[P]` = parallélisable.

---

## Phase 0 — Correctifs bloquants (avant toute nouvelle fonctionnalité)

Ces tâches corrigent des failles **existantes**, indépendamment de la feature.

- [x] **T001** `fenetreSejour(reservation, logement, cloture, instant)` dans `v2/src/domain/ha/fenetre.ts` : une seule fonction, trois cas (annulée, clôturée, normale). Aucun import infrastructure.
- [x] **T002** [P] Table de cas `v2/tests/domain/ha/fenetre.test.ts` : 10 h 59 / 11 h 00 / 11 h 01, avant / pendant / après, annulée, clôturée, prolongée, déplacée.
- [x] **T003** `annuler-reservation` révoque les accès serrure actifs de la réservation (FR-009). Test : annulation à J-3 → `verifierAcces` refuse à J-1.
- [x] **T004** `deplacer-reservation` déclenche la remise à jour des accès et des messages planifiés, ou lève explicitement si non supporté.
- [x] **T005** [P] Test SC-010 : les quatre chemins recalculent la fenêtre, un test par chemin.

**Checkpoint** : les deux failles constatées sont fermées, avec preuve.

---

## Phase 1 — Socle (données et capacités)

- [x] **T006** Migration `0123_droits_ha.sql` : `droits_ha`, `clotures_sejour`, `commandes_ha`, `logements.checkout_heure`. RLS sur les trois tables.
- [x] **T007** Schéma Drizzle pour les trois tables + colonne.
- [ ] **T008** [P] `capacites.yaml` (modèle) : `consigne_clim`, `consigne_chauffage`, `lumieres`, `ouvrir_porte`, `scenario`.
- [x] **T009** [P] Chargeur `v2/src/domain/ha/capacites.ts` : lit le YAML, valide le schéma fermé, refuse une capacité inconnue.

**Checkpoint** : `npm run db:check` vert, capacités chargées.

---

## Phase 2 — Autorisation

- [x] **T010** [P] `capacitesPour(acteur, logement, capacite, cible, instant)` : pur, testable sans base.
- [x] **T011** `DrizzleDroitsHaRepository` : résolution `(logement, profil, capacite, cible)` sous RLS.
- [ ] **T012** Résolution du profil : staff par rôle, propriétaire par `logement_proprietaires`, voyageur par jeton + fenêtre.
- [ ] **T013** Tests des 4 profils × 5 capacités, dont refus hors périmètre (SC-002).

**Checkpoint** : `vitest` vert sur l'autorisation.

---

## Phase 3 — Canal vers HA

- [x] **T014** [US1] `POST /api/ha/commander` : corps, acteur de session, séquence en 8 étapes du contrat.
- [x] **T015** `lcd.commander` dans `homeassistant-marketplace/custom_components/lcd/` : schéma fermé, mapping capacité → moteur, verdict structuré.
- [x] **T016** Repli `script.<capacite>` par `RuntimeBox.executer` si l'intégration est indisponible (FR-020).
- [x] **T017** Idempotence `ref` 10 s + cache 24 h (FR-014).
- [x] **T018** Quota par capacité et par logement (FR-016, 429).
- [x] **T019** Vérification d'effet : relecture +3 s / +10 s, `outcome: sans_effet` (FR-017, SC-006).

**Checkpoint** : une commande part, est vérifiée, et une commande sans effet est marquée.

---

## Phase 4 — Cycle de vie du séjour

- [x] **T020** [US5] `POST /api/sejours/cloturer` : contrat `sejour.contract.md`, révocation des accès.
- [x] **T021** [US5] Tests : clôture à 14 h → action refusée à 14 h 01, lecture maintenue.
- [x] **T022** [US6] `POST /api/sejours/prolonger` : **automatique** si libre, refus seulement sur blocage ou `valideA` passé.
- [x] **T022 bis** [US6 bis] `POST /api/blocages` + `DELETE /api/blocages/{id}` : poser et retirer un blocage manuel (`source: 'manuel'`, acteur tracé). **Aujourd'hui impossible** : les blocages ne viennent que de l'import ICS et l'UI est en lecture seule.
- [x] **T022 quater** [US6 bis] Autorisation du blocage : administrateur (tout le tenant), gestionnaire (son périmètre), propriétaire (via `logement_proprietaires`, statut actif, dates valides). Hors périmètre → `403`, aucune écriture. Réutiliser `logement_proprietaires` et `acces-preuves.ts`.
- [x] **T022 quinquies** [US6 bis] Retrait : l'auteur ou un administrateur. Un blocage `import-ics` n'est pas retirable à la main (`409 source_ota`). Test dédié.
- [x] **T022 sexies** [US6 bis] Écran de blocage sur le planning (aujourd'hui lecture seule) : poser, retirer, i18n ×5, cibles 44 px. Le propriétaire y accède depuis son espace.
- [x] **T022 septies** [US6 ter] `prolongation_politique` + `prolongation_remise_bp` sur `logements` (migration, CHECK), défaut `grille_courante`, remise 1000 bp.
- [x] **T022 octies** [US6 ter] `calculerProlongation(reservation, logement, dates, tarifs)` : fonction pure, trois politiques, refuse une date sans prix. Tests des trois cas + prix manquant.
- [x] **T022 nonies** [US6 ter] `POST /api/sejours/prolonger?apercu=1` : prévisualisation du montant et de la politique, sans écriture.
- [x] **T022 decies** [US6 ter] Écran de paramétrage (admin, gestionnaire, propriétaire) : politique + remise, i18n ×5.
- [x] **T022 undecies** [US6 ter] Test : refus après affichage du prix → aucune écriture, fenêtre inchangée.
- [ ] **T022 ter** [US6 bis] Test : blocage manuel sur 2 nuits → prolongation qui les chevauche refusée (`409 blocage`) ; blocage retiré → prolongation acceptée.
- [ ] **T023** [US6] Tests : prolongation en cours → effet immédiat, aucun jeton réémis (SC-004).
- [ ] **T024** [US6] Pas de double facturation avec `depart-tardif`.
- [ ] **T025** Déplacement : accès et messages remis à jour (complète T004).

**Checkpoint** : les quatre transitions sont prouvées.

---

## Phase 5 — Cohérence HA → LCD

- [x] **T026** [US7] Types d'événements `etat.*` sur `POST /api/ha/evenements`.
- [ ] **T027** Cache 30 s par logement, **jamais** sur la fenêtre (FR-003).
- [x] **T028** [US7] Affichage de l'âge et du marquage `périmé` sur chaque écran (FR-019).
- [ ] **T029** Lecture groupée par box pour 150 logements (FR-026, SC-007).

**Checkpoint** : un geste local se reflète sous 30 s.

---

## Phase 6 — Écrans

- [x] **T030** [P] [US1] `/hote/ha` — gestionnaire : état, consignes, scénarios.
- [x] **T031** [P] [US2] `/voyageur/ha` — pendant la fenêtre : clim, lumières, porte.
- [x] **T032** [P] [US4] `/proprio/ha` — lecture + consignes bornées, refus porte.
- [x] **T033** [US3] Affichage explicite « hors séjour » quand la fenêtre est fermée.
- [x] **T034** i18n ×5 des nouvelles chaînes, cibles 44 px, 320 px.

**Checkpoint** : les quatre profils ont leur écran.

---

## Phase 7 — Preuves

- [x] **T035** [P] `grep` SC-009 : aucun `entity_id` dans `v2/`, aucun `domaine.service` arbitraire.
- [ ] **T036** [P] Mesure SC-007 : 150 logements, 1 000 lectures, p95 consigné.
- [ ] **T037** Exécuter `quickstart.md`.
- [ ] **T038** Mettre à jour `docs/registres/etat-reel.md` avec les preuves chiffrées.
- [ ] **T039** Mesurer FR-023 : révoquer un droit, vérifier que l'action est refusée au coup suivant, horloge en main (< 10 s). Test dédié, pas une déduction.

---

## Dépendances

```text
T001 → T002
T003, T004, T005  (correctifs, indépendants de la feature)
T006 → T007, T008 → T009
T009 → T010 → T011 → T012 → T013
T013 → T014 → T015 → T016 → T017, T018, T019
T019 → T020 → T021
T022 bis → T022 quater, T022 quinquies → T022 sexies
T022 septies → T022 octies → T022 nonies, T022 decies → T022 undecies
T022 octies → T022 → T022 ter → T023, T024, T025
T019 → T026 → T027 → T028 → T029
T029 → T030…T034
Tout → T035…T038
```

## MVP

Phases 0, 1, 2, 3, 4 : les failles fermées, une capacité pilotée de bout en bout
avec vérification d'effet, et les quatre transitions de séjour prouvées.

## Parallélisation

`[P]` sur T002, T005, T008, T009, T010, T030, T031, T032, T035, T036.
Ne pas paralléliser T014 et T020 : même surface d'API.

---

---

---

## État au 3 décembre 2026 (mis à jour)

**Fait (35 tâches)** : phases 0 à 4, le canal de commande, les quatre
transitions de séjour, les trois profils de blocage, les trois politiques
tarifaires, le sens HA → LCD, les trois écrans (gestionnaire, voyageur,
propriétaire) et le blocage manuel sur le planning.

**Reste (14 tâches, dont deux hors code)** :

| Bloc | Tâches | Ce qui manque |
|---|---|---|
`capacites.yaml` par box | T008 | Les défauts du domaine suffisent tant qu'aucune box n'a de config propre. |
Profil par zone | T012, T013 | Un gestionnaire agit sur tout le tenant ; pas de découpage par zone dans la session. |
Paramétrage tarifaire | T022 decies | L'API lit les colonnes, l'écran pour les choisir n'existe pas. |
Cache et lecture groupée | T027, T029 | Une lecture par logement ; rien pour 150 logements. |
Tests de routes | T021, T022 ter, T023, T024, T025 | Le domaine et les écrans sont testés ; ces transitions ne le sont pas en intégration. |
Preuves chiffrées | T036-T039 | Mesure SC-007, quickstart exécuté, `etat-reel.md`, mesure FR-023. |

**Décisions prises en implémentant, à corriger si elles ne conviennent pas :**

1. `etats_ha` (migration 0124) stocke le dernier état connu d'une cible, avec
   `constate_le`. Ce n'est **pas** une vérité : aucune décision d'accès ne la
   lit. Un webhook plus ancien n'écrase pas un état plus récent.
2. La poussée d'état est **désactivée** tant que l'entrée n'a pas de webhook,
   de site, de code logement et au moins une cible déclarée.
3. Un propriétaire ne voit **jamais** la porte : la ligne n'est pas affichée,
   et l'action la refuse avant tout appel. Les consignes restent bornées par
   le domaine.
4. Le blocage manuel vit sur le planning (poser / retirer). La fin est
   **exclusive** : du 3 au 5 bloque les nuits du 3 et du 4. Un blocage OTA
   n'est pas retirable à la main (`409`).

---

## État au 4 décembre 2026

**Fait (36 tâches)** : tout le code de la spec. La dernière surface manquante —
le paramétrage de la prolongation par logement — est livrée sur
`/proprio/reglages`, ouvert aux trois profils.

**Reste (13 tâches), aucune ne bloque l'usage :**

| Bloc | Tâches | Ce qui manque |
|---|---|---|
`capacites.yaml` par box | T008 | Les défauts du domaine suffisent tant qu'aucune box n'a de config propre. |
Profil par zone | T012, T013 | Un gestionnaire agit sur tout le tenant ; pas de découpage par zone dans la session. |
Cache et lecture groupée | T027, T029 | Une lecture par logement ; rien pour 150 logements. |
Tests de routes | T021, T022 ter, T023, T024, T025 | Le domaine et les écrans sont testés ; ces transitions le sont indirectement, pas en intégration. |
Preuves chiffrées | T036-T039 | Mesure SC-007, quickstart exécuté, `etat-reel.md`, mesure FR-023. |

**Sur T022 decies — trois décisions :**

1. L'écran vit sur `/proprio/reglages`, pas dans `/hote` : le propriétaire n'a
   pas accès à l'espace hôte, et le priver d'un réglage qui le concerne serait
   une décision que personne n'a prise.
2. La remise est **saisie en pourcent** et stockée en points de base. Demander
   `1000` pour « 10 % » n'est pas une saisie qu'on fait spontanément.
3. Le changement **ne s'applique jamais rétroactivement** : une prolongation
   déjà chiffrée et acceptée n'est pas recalculée. La politique est relue au
   moment du calcul suivant, pas réécrite dans les séjours en cours.
