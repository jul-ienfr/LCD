# Feature Specification: Contrôle du Home Assistant de l'appartement depuis LCD

```text
Statut : IMPLÉMENTÉ — 49/49 tâches, preuves dans `preuves.md` (2026-12-05)
Propriétaire : fondateur
Dernière vérification : 2026-12-05
Remplace / remplacé par : —
Source de vérité : specs/008-controle-ha-depuis-lcd/spec.md
```

**Feature Branch** : `008-controle-ha-depuis-lcd`
**Created** : 2026-12-02
**Status** : Draft — 7 histoires priorisées.
**Input** : « Le but est vraiment que depuis LCD on puisse contrôler le Home Assistant de l'appartement, soit le propriétaire, soit admin, soit gestionnaire, soit le voyageur pendant ses dates de location. Certaines tâches seront faites directement dans Home Assistant local, mais il faut également avoir toutes les connexions entre. Les 2 fiables, qualitatives et performantes. »

---

## 1. Contexte et problème

LCD **lit** aujourd'hui le parc (aperçu, alertes, santé des box) et **exécute une seule écriture** : ouvrir une porte, via un script de garde HA. Il ne permet pas de piloter le logement au quotidien — consigne de climatisation, chauffage, lumières, scènes — alors que c'est l'usage le plus fréquent d'une location courte durée.

Quatre populations doivent agir, avec des droits différents :

- **administrateur** — tous les logements, plus le diagnostic ;
- **gestionnaire** — les logements confiés, le confort et les scénarios ;
- **propriétaire** — son logement, en lecture et consignes bornées ;
- **voyageur** — le logement qu'il occupe, **pendant ses dates de location uniquement**.

Par ailleurs, certaines tâches resteront faites **directement dans Home Assistant local** (bouton mural, automatisation de la box). L'état doit rester cohérent entre les deux étages : ce n'est pas un remplacement de l'un par l'autre, mais une **connexion** entre les deux.

### Deux défauts constatés, qui bloquent la feature

**D1 — La fenêtre du voyageur n'est pas bornée par le séjour.** Le jeton voyageur dure 60 jours fixes (`v2/src/lib/voyageur-token.ts`) et ne porte aucune date de séjour. `reservations.debut` / `fin` sont des dates sans heure. Un voyageur peut donc agir bien avant son arrivée et bien après son départ. La brique correcte existe (`fenetreAcces()` dans `v2/src/domain/acces-serrure.ts`, 15 h / 11 h) mais ne protège que le code de serrure.

**D2 — La validité n'est jamais recalculée après la création.** Ni `annuler-reservation` (ne révoque aucun accès), ni `deplacer-reservation` (écrit de nouvelles dates sans toucher aux accès) ne recalculent la fenêtre. Un séjour annulé garde son code ; un séjour déplacé garde ses anciennes dates d'accès.

### Ce qui n'est pas le problème

- Le talk et la politique de garde RING : hors périmètre.
- L'interface de Home Assistant lui-même : elle reste l'UI locale.
- La domotique personnelle du propriétaire, hors packages LCD.

---

## 2. Décisions structurantes

| # | Décision | Raison |
|---|---|---|
| D0 | **`gestionnaire` est un alias d'`operateur`** | Pas de nouveau rôle : l'opérateur couvre déjà « logements confiés ». Trancher un alias évite une migration de rôle et respecte la matrice d'accès existante |
| D1 | **LCD décide, HA exécute** | Une seule autorité d'autorisation. Recopier la règle dans HA crée deux vérités |
| D2 | **La fenêtre n'est jamais dans le jeton** | Sinon une prolongation ou une annulation exige de réémettre un lien |
| D3 | **La fenêtre est résolue à chaque requête** | Elle suit la réservation sans redémarrage ni cache long |
| D4 | **Deux niveaux de capacité** : lecture et action | Après son départ, le voyageur garde les informations, pas le logement |
| D5 | **Capacités fermées, jamais `domaine.service` libre** | Une liste ouverte transforme LCD en accès root à HA |
| D6 | **Les capacités sont décrites en données**, pas en code | Ajouter « volets » ne doit pas toucher quatre fichiers |
| D7 | **La garde physique reste dans le script HA** | Cooldown, fenêtre, kill-switch : une seule source |
| D8 | **Chaque action est vérifiée par relecture d'état** | Sinon LCD affiche ce qu'il a demandé, pas ce qui est |
| D9 | **La prolongation est automatique si le logement est libre** | Le voyageur n'attend pas une validation pour rester une nuit de plus. Un blocage posé par un gestionnaire prime : c'est le seul cas où la prolongation est refusée |

---

## 3. User Scenarios & Testing

### User Story 1 — Le gestionnaire règle le confort d'un logement (P1)

Le gestionnaire ouvre l'écran d'un logement confié, voit la température, règle la consigne de climatisation dans les bornes, et voit la confirmation.

**Independent Test** : régler une consigne sur un logement, vérifier qu'elle arrive à HA et que l'état relu correspond.

**Acceptance Scenarios**

1. **Given** un gestionnaire affecté à un logement, **When** il règle la clim à 22 °C, **Then** la commande part, l'état est relu et affiché comme appliqué.
2. **Given** une consigne hors bornes (12 °C), **When** il valide, **Then** le refus est immédiat avec les bornes affichées, aucun appel réseau.
3. **Given** un logement qu'il ne gère pas, **When** il tente d'y accéder, **Then** refus serveur, pas seulement masqué.

### User Story 2 — Le voyageur pilote le logement pendant son séjour (P1)

Le voyageur, via son lien signé, règle la clim et la lumière pendant ses dates.

**Independent Test** : avec une réservation en cours, régler la clim ; vérifier l'effet et la trace.

**Acceptance Scenarios**

1. **Given** un séjour en cours (entre `valideDe` et `valideA`), **When** le voyageur règle la clim, **Then** la commande est acceptée et tracée à son nom.
2. **Given** le même séjour, **When** il tente un scénario absent de la liste autorisée, **Then** refus.

### User Story 3 — La borne temporelle est stricte à la minute (P1)

Un séjour qui commence à 11 h ne donne **aucun** droit d'action à 10 h 59 ; à 11 h 01 le jour du départ, plus aucun.

**Independent Test** : table de cas temporels sur `fenetreAcces`, plus un test de bout en bout à la minute.

**Acceptance Scenarios**

1. **Given** un séjour 11 h → 11 h, **When** il est 10 h 59, **Then** toute action sur le logement est refusée, mais le guide reste lisible.
2. **Given** le même séjour, **When** il est 11 h 00, **Then** l'action est autorisée.
3. **Given** le même séjour, **When** il est 11 h 01 le jour du départ, **Then** l'action est refusée et le guide reste lisible.
4. **Given** une réservation annulée, **When** le voyageur tente d'agir pendant les dates prévues, **Then** refus.

### User Story 4 — Le propriétaire consulte et borne (P2)

Le propriétaire voit l'état de son logement et l'historique de ses consignes ; il peut poser des bornes, pas agir sur la porte.

**Independent Test** : lecture d'état, tentative de modification des bornes, refus sur la porte.

**Acceptance Scenarios**

1. **Given** un propriétaire lié à un logement, **When** il consulte, **Then** il voit l'état et son âge.
2. **Given** le même, **When** il tente d'ouvrir la porte, **Then** refus explicite.

### User Story 5 — Le voyageur part avant la fin prévue (P1)

Le voyageur, ou le gestionnaire, signale le départ. L'accès au logement se coupe immédiatement ; il garde ses informations.

**Independent Test** : clôturer un séjour en cours, vérifier que l'action est refusée tout de suite et que la lecture reste possible.

**Acceptance Scenarios**

1. **Given** un séjour en cours, **When** le départ est signalé à 14 h, **Then** à 14 h 01 toute action est refusée.
2. **Given** ce départ, **When** le voyageur ouvre son lien, **Then** il voit toujours guide, factures et avis.
3. **Given** ce départ, **When** la clôture s'exécute, **Then** les accès serrure actifs de la réservation sont révoqués.
4. **Given** personne ne signale le départ, **When** `valideA` est atteint, **Then** l'action est refusée (comportement de repli).

### User Story 6 — Le voyageur prolonge son séjour (P1)

Le voyageur reste deux nuits de plus. Les nouvelles dates sont acceptées si le logement est libre, et la fenêtre s'allonge sans renvoyer de lien.

**Independent Test** : prolonger une réservation en cours, vérifier l'effet immédiat et l'absence de réémission de jeton.

**Acceptance Scenarios**

1. **Given** un séjour en cours, **When** il est prolongé de 2 nuits libres, **Then** la fenêtre s'allonge immédiatement, sans nouveau lien.
2. **Given** une nuit déjà prise, **When** la prolongation est demandée, **Then** `409`, aucune écriture, fenêtre inchangée.
3. **Given** un séjour où `valideA` est passé, **When** on demande une prolongation, **Then** refus : il faut une nouvelle réservation.
4. **Given** un départ tardif déjà facturé, **When** la prolongation est acceptée, **Then** aucune double facturation.

### User Story 6 bis — Bloquer des dates (P1)

Trois profils peuvent rendre des dates indisponibles : **gestionnaire**,
**administrateur**, **propriétaire**. Usages : travaux, entretien, et surtout
usage personnel du propriétaire — il doit pouvoir occuper son logement sans
passer par la conciergerie.

Une prolongation de voyageur ne peut jamais écraser un blocage.

**Why this priority** : sans blocage manuel, la règle « prolongation
automatique si libre » n'a pas de garde-fou. Aujourd'hui, la table `blocages`
n'est alimentée que par l'import ICS et l'écran de planning l'affiche en
lecture seule.

**Independent Test** : poser un blocage avec chaque profil, vérifier la portée
et le refus d'une prolongation qui le chevauche.

**Matrice d'autorisation**

| Acteur | Peut bloquer | Sur quels logements | Retire ses blocages |
|---|---|---|---|
| Administrateur | ✓ | tous ceux du tenant | oui |
| Gestionnaire (alias `operateur`) | ✓ | ceux de son périmètre | oui |
| Propriétaire | ✓ | ceux où il est lié par `logement_proprietaires` (statut actif, dates valides) | oui |
| Voyageur | ✗ | — | — |

**Règles de portée**

- Le propriétaire ne peut poser de blocage que sur ses logements ; un
  propriétaire non lié, révoqué ou hors dates obtient `403`.
- Un blocage posé par un propriétaire n'est pas modifiable par un autre
  propriétaire, même sur le même logement.
- Un administrateur peut retirer n'importe quel blocage **manuel** ; un blocage
  importé d'une OTA n'est retiré que si son flux disparaît.
- Le retrait est toujours tracé avec l'acteur.

**Acceptance Scenarios**

1. **Given** un logement libre, **When** le gestionnaire bloque le 6 et le 7,
   **Then** les deux nuits apparaissent indisponibles au planning.
2. **Given** ce blocage, **When** un voyageur demande une prolongation qui
   l'empiète, **Then** refus `409 blocage`, fenêtre inchangée.
3. **Given** le propriétaire lié à ce logement, **When** il bloque le 12 et le
   13, **Then** le blocage est posé, avec son identité en acteur.
4. **Given** un propriétaire **non lié** au logement, **When** il tente de
   bloquer, **Then** `403`, aucune écriture.
5. **Given** un blocage posé par erreur, **When** son auteur le retire,
   **Then** la prolongation redevient possible.
6. **Given** une demande de prolongation sur des dates bloquées par un import
   OTA, **When** elle arrive, **Then** refus de la même façon : un blocage est
   un blocage, quelle que soit sa source.
7. **Given** un blocage OTA, **When** un administrateur tente de le retirer à la
   main, **Then** refus : seul le flux OTA le retire.

---

### User Story 6 ter — Choisir comment se facture une prolongation (P1)

Les trois mêmes acteurs que le blocage — administrateur, gestionnaire,
propriétaire — choisissent, **pour chaque logement**, comment une nuit
supplémentaire est facturée. Le paramétrage vit dans le logement, pas dans le
code : deux logements peuvent avoir deux politiques.

**Why this priority** : une prolongation change les dates et l'accès ; elle
change aussi le montant dû. Laisser ce montant implicite produit soit une
contestation, soit une perte.

**Les trois politiques**

| Valeur | Nom | Règle | Quand c'est le bon choix |
|---|---|---|---|
| `grille_courante` | **Grille courante** | Chaque nuit ajoutée est facturée au prix de `tarifs` **pour sa date** | Défaut. Le logement se vend au prix du jour, comme une nouvelle réservation |
| `pleine_nuit` | **Pleine nuit, prix affiché** | Les nuits ajoutées sont facturées au **prix moyen nuit de la réservation d'origine** | Le prix est connu à l'avance par le voyageur ; il ne subit pas une hausse de dernière minute |
| `degressif` | **Prix dégressif** | Les nuits ajoutées sont facturées avec une **remise forfaitaire configurable** sur le prix de la grille | Pas de nouveau ménage, pas de nouveau check-in : le coût réel d'une nuit de plus est inférieur |

**Défaut recommandé** : `grille_courante`. C'est la politique la plus simple,
la plus défendable, et la seule qui se calcule aujourd'hui sans nouvelle
donnée. Elle évite le cas où un voyageur prolonge en pleine haute saison au
prix d'une réservation faite hors saison.

**Acceptance Scenarios**

1. **Given** un logement en `grille_courante`, **When** le voyageur prolonge de
   2 nuits, **Then** le montant ajouté = somme des prix `tarifs` des deux dates.
2. **Given** un logement en `pleine_nuit`, **When** il prolonge, **Then** le
   montant ajouté = prix moyen nuit de la réservation × 2.
3. **Given** un logement en `degressif` à 20 %, **When** il prolonge, **Then**
   le montant ajouté = prix grille des dates × 0,8.
4. **Given** un voyageur à qui l'on affiche le montant avant validation,
   **When** il refuse, **Then** aucune écriture, la fenêtre reste inchangée.
5. **Given** un propriétaire de ce logement, **When** il change la politique,
   **Then** le changement s'applique aux prolongations suivantes, jamais à une
   prolongation déjà acceptée.
6. **Given** le prix de la grille est absent pour une date ajoutée, **When** la
   prolongation est demandée, **Then** refus `400 prix_indisponible` : on ne
   devine pas un prix.

**Précision sur « prix affiché »**

Une réservation ne stocke aujourd'hui qu'un `montantCentimes` total, pas le
prix nuit par nuit. « Prix au moment de la réservation » se calcule donc comme
le **prix moyen nuit** (`montantCentimes ÷ nuits`). C'est une approximation
honnête, à documenter dans l'écran : « prix moyen de votre séjour ».

**Le voyageur peut-il refuser après avoir vu le prix ?**

Oui, et c'est obligatoire : le montant et la politique du logement sont
affichés **avant** validation. Refuser n'écrit rien.

---

### User Story 7 — Un geste local reste cohérent (P2)

Quelqu'un agit sur le mur ; LCD finit par l'afficher, et ne prétend jamais le contraire.

**Independent Test** : simuler une commande qui n'a pas d'effet, vérifier le marquage `sans_effet`.

**Acceptance Scenarios**

1. **Given** une commande acceptée par HA sans effet sur l'appareil, **When** l'état est relu à +10 s, **Then** l'écran affiche `sans_effet`, jamais « appliqué ».
2. **Given** une box muette, **When** l'écran charge, **Then** la donnée est affichée avec son âge, marquée périmée.
3. **Given** une action locale, **When** elle produit un événement HA, **Then** LCD met à jour son état sous 30 s.

### Edge Cases

- Deux commandes simultanées sur le même logement : sérialisées, la seconde voit l'état de la première.
- Commande pendant que la box redémarre : refus explicite, pas de mise en attente silencieuse.
- Jeton voyageur expiré (60 j) mais séjour non commencé : refus, guide accessible via un nouveau lien.
- Réservation déplacée : la fenêtre suit, pas les anciennes dates.
- Propriétaire et voyageur présents en même temps : lecture pour les deux, action au voyageur seul.

---

## 4. Requirements

### Fenêtre et identité

- **FR-001** : La fenêtre d'action du voyageur DOIT être dérivée de la réservation à chaque requête, jamais stockée dans le jeton.
- **FR-002** : La fenêtre DOIT réutiliser `fenetreAcces`, avec les heures du logement ou les défauts 15 h / 11 h.
- **FR-003** : Toute action sur le logement DOIT être refusée hors fenêtre, à la minute.
- **FR-004** : La lecture (guide, factures, avis, support) DOIT rester accessible hors fenêtre à un voyageur identifié.
- **FR-005** : Un jeton de séjour annulé NE DOIT donner aucune action, même dans les dates prévues.

### Cycle de vie du séjour

- **FR-006** : Le système DOIT permettre de clôturer un séjour (départ anticipé) avec un acteur tracé.
- **FR-007** : La clôture DOIT révoquer les accès serrure actifs de la réservation.
- **FR-008** : Le système DOIT permettre de prolonger un séjour si le logement est libre, après contrôle d'anti-chevauchement.
- **FR-009** : Annuler, déplacer ou prolonger une réservation DOIT recalculer la fenêtre d'accès ; aucun de ces chemins ne doit toucher au jeton.
- **FR-010** : Une prolongation demandée après `valideA` DOIT être refusée.
- **FR-010 bis** : Une prolongation DOIT être acceptée **automatiquement** si les nuits demandées sont libres, sans validation humaine.
- **FR-010 ter** : Une prolongation DOIT être refusée si les nuits chevauchent un **blocage**, quelle que soit sa source (`import-ics` ou `manuel`). Le motif exposé est `blocage`.
- **FR-010 quater** : Le système DOIT permettre de **poser et retirer** un blocage manuel. Trois acteurs y sont autorisés : administrateur, gestionnaire, propriétaire — chacun dans son périmètre. Aujourd'hui `blocages` n'est alimentée que par l'import ICS et l'UI est en lecture seule.
- **FR-010 sexies** : Le propriétaire DOIT pouvoir bloquer uniquement les logements où `logement_proprietaires` le lie avec un statut actif et des dates valides ; hors périmètre → `403`, aucune écriture.
- **FR-010 septies** : Un blocage `manuel` DOIT être retirable par son auteur ou par un administrateur. Un blocage `import-ics` NE DOIT PAS être retirable à la main : seul son flux le retire.
- **FR-010 nonies** : La politique de prolongation DOIT être paramétrable par logement parmi trois valeurs : `grille_courante` (défaut), `pleine_nuit`, `degressif`.
- **FR-010 decies** : L'administrateur, le gestionnaire du périmètre et le propriétaire du logement DOIVENT pouvoir changer cette politique. Le changement ne s'applique jamais rétroactivement.
- **FR-010 undecies** : Le montant d'une prolongation DOIT être calculé avant écriture, affiché au voyageur, et accepté explicitement par lui. Un refus n'écrit rien.
- **FR-010 duodecies** : Si le prix d'une date ajoutée est indisponible, la prolongation DOIT être refusée (`prix_indisponible`). Aucun prix n'est deviné ni reporté d'une autre date.
- **FR-010 terdecies** : Le paramétrage DOIT être modifiable sans redéploiement ni migration de données.
- **FR-010 octies** : Chaque blocage DOIT porter son acteur, sa source et son motif ; l'audit DOIT permettre de savoir qui a bloqué, quand, et pourquoi.
- **FR-010 quinquies** : `gestionnaire` DOIT être traité comme un alias d'`operateur` : mêmes droits, aucune migration de rôle, aucune nouvelle entrée dans `ROLES_UTILISATEUR`.
- **FR-011** : La résolution de fenêtre DOIT être centralisée en une fonction unique appelée par les cinq chemins (création, annulation, déplacement, clôture, prolongation).

### Capacités et périmètre

- **FR-012** : Chaque capacité DOIT être décrite en données (moteur, bornes, vérification), pas en code.
- **FR-013** : Aucune capacité NE DOIT permettre d'appeler un `domaine.service` arbitraire.
- **FR-014** : Toute commande DOIT porter logement, capacité, acteur, source et référence idempotente.
- **FR-015** : Une consigne hors bornes DOIT être refusée avant tout appel réseau.
- **FR-016** : Le système DOIT limiter le débit par capacité et par logement.

### Cohérence avec Home Assistant

- **FR-017** : Chaque commande DOIT être vérifiée par relecture d'état ; un état inchangé DOIT être marqué `sans_effet`.
- **FR-018** : Un geste fait dans HA local DOIT produire un événement signé vers LCD.
- **FR-019** : LCD NE DOIT JAMAIS afficher un état périmé comme frais ; l'âge DOIT être visible.
- **FR-020** : Si l'intégration HA est indisponible, le système DOIT se replier sur un script HA appelé par l'API REST.

### Traçabilité et sécurité

- **FR-021** : Toute demande DOIT produire exactement une ligne d'audit, acceptée, refusée ou échouée.
- **FR-022** : L'audit DOIT porter l'acteur réel, y compris lorsqu'un administrateur agit « comme » un autre.
- **FR-023** : Une révocation de droits DOIT couper l'accès en moins de 10 secondes.
- **FR-024** : Aucun jeton, aucun mot de passe ne DOIT apparaître dans un journal, une entité ou un événement.
- **FR-025** : Une panne réseau DOIT NE PAS être rejouée automatiquement pour une écriture.

### Performance

- **FR-026** : La lecture groupée DOIT se faire par box, pas par logement.
- **FR-027** : Les écritures DOIVENT être sérialisées par logement.

---

## 5. Key Entities

- **Capacité** : une action autorisée (nom, moteur HA, bornes, vérification, délai). Décrite en données.
- **DroitHa** : `(logement, profil, capacité, cible, limites, source)`. Porte la réponse « qui peut quoi, où ».
- **Fenêtre** : `(valideDe, valideA)` dérivée d'une réservation à la minute.
- **CommandeHa** : `(logement, capacité, cible, valeur, acteur, ref)` + `outcome` et `reason`.
- **Clôture/séjour** : `fin_reelle`, acteur, motif.

---

## 6. Success Criteria

- **SC-001** : Un gestionnaire règle une consigne en moins de 20 secondes, sans documentation.
- **SC-002** : 100 % des actions hors fenêtre sont refusées côté serveur, prouvé par table de cas (avant, pendant, après, annulée, clôturée).
- **SC-003** : Après clôture d'un séjour, aucune action n'est possible à +1 minute ; la lecture reste possible.
- **SC-004** : Une prolongation prend effet sans qu'aucun lien soit réémis.
- **SC-005** : 100 % des demandes produisent une ligne d'audit, y compris les refus.
- **SC-006** : Une commande sans effet est marquée `sans_effet` dans 100 % des cas testés.
- **SC-007** : Lecture cache chaud < 20 ms ; écran 150 logements < 1,5 s.
- **SC-008** : Ajouter une capacité ne demande aucune modification de code applicatif.
- **SC-009** : Aucun `entity_id` HA ne descend dans v2 ; aucun `domaine.service` arbitraire ne remonte d'v2.
- **SC-010** : Annuler, déplacer, clôturer et prolonger recalculent la fenêtre à 100 %, prouvé par quatre tests dédiés.

---

## 7. Out of Scope

- Le talk bidirectionnel Ring (spec 007).
- La facturation d'une prolongation (décision commerciale).
- Le remboursement d'un départ anticipé.
- La détection automatique de présence.
- L'accès aux appareils non déclarés dans les capacités.

---

## 8. Assumptions

- A1 : Une box HA peut servir plusieurs logements d'un même tenant.
- A2 : Les heures d'arrivée et de départ sont par logement, avec défauts 15 h / 11 h.
- A3 : `reservations.statut` est la source de vérité de l'état d'un séjour.
- A4 : Le jeton voyageur porte l'identité, jamais la validité.
- A5 : Une annulation est un geste humain, jamais automatique.
