# Implementation Plan: Contrôle du Home Assistant de l'appartement depuis LCD

```text
Statut : IMPLÉMENTÉ — 49/49 tâches (2026-12-05)
Date : 2026-12-02
Propriétaire : fondateur
Portée : pilotage HA par profil depuis LCD (admin, gestionnaire, propriétaire, voyageur)
Dépend de : 007 (sites / portes / webhook signé), ADR-007 (runtime pluggable)
Source de vérité : ce fichier pour l'intention ; le code pour l'état
```

**Input** : « Le but est vraiment que depuis LCD on puisse contrôler le Home Assistant de l'appartement, soit le propriétaire, soit admin, soit gestionnaire, soit le voyageur pendant ses dates de location. Certaines tâches seront faites directement dans Home Assistant local, mais il faut également avoir toutes les connexions entre. Les 2 fiables, qualitatives et performantes. »

---

## Summary

Aujourd'hui LCD **lit** le parc et **exécute une seule écriture** (ouvrir une porte). Ce plan ajoute le pilotage courant du HA d'un logement : consignes de clim et chauffage, lumières, scènes, diagnostic, avec quatre profils et des droits différents.

Le principe structurant : **LCD décide, HA exécute**. L'autorisation, la portée par logement et l'audit vivent dans `v2`. La garde physique (cooldown, fenêtre, kill-switch, code serrure) reste dans le script HA. Aucune règle d'autorisation n'est recopiée dans HA, et aucune garde physique n'est recopiée dans LCD.

## Technical Context

**Langage** : TypeScript 5/6, SvelteKit 3, Svelte 5, Drizzle, PostgreSQL 18 (`v2/`).
**Intégration HA** : Python, `homeassistant-marketplace/custom_components/lcd/`.
**Contrats existants réutilisés** :
- `RuntimeBox` (`v2/src/application/ports/runtime-box.ts`) — `etat`, `executer`.
- `POST /api/ha/evenements` — webhook signé HMAC, anti-rejeu 300 s.
- `POST /api/portes/ouvrir` — ouverture auditée, motifs fermés.
- `logement_proprietaires` — jointure propriétaire ↔ logement, avec `statut` et dates.
- `verifierTokenVoyageur` (`v2/src/lib/voyageur-token.ts`) — jeton signé portant `logementId` et `reservationId`.

**Testing** : `npm run check`, `npx vitest run`, `npm run build`, `npm run db:check` dans `v2/` ; `pytest` dans `homeassistant-marketplace/`.

**Scale** : 1 tenant, 2 logements au départ ; doit tenir 150 logements × 4 profils sans changement de schéma.

## Constitution Check

*GATE : évalué avant Phase 0, re-vérifié après Phase 1.*

| Principe | Portée | Statut |
|---|---|---|
| **I. Périmètre V2 uniquement** | Tout le code va dans `v2/` et `homeassistant-marketplace/` ; aucun script V1/lab lancé | **PASS** — aucun fichier de `deploy/`, `lab/`, `web/` touché |
| **II. HTML-first et domaine pur** | `src/domain/ha/` n'importe ni Drizzle, ni SvelteKit, ni HTTP | **PASS avec condition C1** |
| **III. Sécurité et isolation tenant** | `tenant_id` depuis la session, RLS, `verifierAccesApi()` | **PASS avec condition C2** |
| **IV. Qualité vérifiable** | Test, plan de retrait, doc pour chaque brique | **PASS** — plan de retrait au § Complexity Tracking |
| **V. Accessibilité et i18n progressif** | 5 langues, aucune chaîne en dur, 44 px, 320 px | **PASS avec condition C3** |

### Conditions

- **C1** — `capacitesPour()`, `fenetreSejour()` et `calculerProlongation()`
  vivent dans `src/domain/ha/` et ne reçoivent que des types du domaine. Le
  port `RuntimeBox` est injecté. Aucun import `@/infrastructure` dans le
  domaine.
- **C2** — `droits_ha`, `clotures_sejour` et `commandes_ha` portent `tenant_id`
  et une politique RLS. La vérification `(logement, profil, capacité)` est
  faite **en base**, dans la même requête que la résolution : sinon un
  `logement_id` valide d'un autre tenant reste atteignable.
- **C3** — Les quatre écrans (admin, gestionnaire, propriétaire, voyageur)
  passent par le dictionnaire typé. Aucune chaîne HA (`entity_id`, nom de
  service) ne remonte en UI.

### Complexity Tracking

| Violation | Pourquoi c'est nécessaire | Alternative rejetée |
|---|---|---|
| Un second canal d'appel (repli `script.*`) en plus de `lcd.commander` | L'intégration HA peut être indisponible alors que HA fonctionne ; sans repli, plus aucune commande ne passe | Canal unique : un point de défaillance unique sur une fonction de confort |
| Une capacité décrite en données (`capacites.yaml`) plutôt qu'en code | Ajouter « volets » doit être un ajout de fichier, pas une modification dans quatre couches | Liste en dur : chaque capacité touche domaine, intégration, schéma et écrans |
| Trois politiques de tarification au lieu d'une | Le prix d'une nuit ajoutée n'a pas de bonne réponse unique selon le logement | Politique unique : soit elle surfacture un logement saisonnier, soit elle sous-facture un logement qui veut fidéliser |

**Plan de retrait** : les trois tables et les trois colonnes sont additives.
Suppression par une migration descendante (`0123` inverse), sans toucher
`logements`, `reservations` ni `audit_logs`. `BOX_RUNTIME_CONFIG` reste lisible :
retirer la feature ramène au comportement actuel (ouverture de porte seule) sans
perte.

## Structure du projet

### Documentation (cette feature)

```text
specs/008-controle-ha-depuis-lcd/
├── spec.md                  # ce qui et pourquoi
├── plan.md                  # ce fichier
├── research.md              # départ anticipé, prolongation, déplacement
├── data-model.md            # tables, fenêtre dérivée, tarification
├── quickstart.md            # vérifications exécutables
├── analyze.md               # contrôle croisé
├── etude-critique.md        # critique initiale du plan
├── contracts/
│   ├── commande-ha.contract.md
│   └── sejour.contract.md
├── checklists/
│   └── requirements.md
└── tasks.md
```

### Code source (répertoires concernés)

```text
v2/
├── drizzle/
│   └── 0123_droits_ha.sql                      # 3 tables + 3 colonnes
├── src/
│   ├── domain/ha/
│   │   ├── fenetre.ts                          # source UNIQUE de la fenêtre
│   │   ├── capacites.ts                        # chargeur capacites.yaml
│   │   ├── politique-tarifaire.ts              # 3 politiques de prolongation
│   │   └── droit-ha.ts                         # types fermés
│   ├── application/
│   │   ├── ports/
│   │   │   ├── droits-ha-repository.ts
│   │   │   └── runtime-box.ts                  # + lire(), + commander()
│   │   └── services/
│   │       ├── commander-ha.ts
│   │       ├── prolonger-sejour.ts
│   │       └── cloturer-sejour.ts
│   ├── infrastructure/db/repositories/
│   │   └── droits-ha-repository.ts
│   └── routes/
│       ├── api/ha/commander/+server.ts
│       ├── api/sejours/{cloturer,prolonger}/+server.ts
│       ├── api/blocages/+server.ts
│       ├── hote/ha/
│       ├── proprietaire/ha/
│       └── voyageur/ha/
└── tests/
    ├── domain/ha/
    ├── application/
    └── routes/
```

**Décision de structure** : le domaine `ha/` est isolé pour que la fenêtre, les
capacités et la tarification soient testables sans base ni réseau. C'est la
condition C1.

## Décisions à trancher avant code

| # | Question | Recommandation |
|---|---|---|
| D1 | `gestionnaire` : nouveau rôle ou alias d'`operateur` ? | Nouveau rôle explicite : la portée « logements confiés » diffère de l'opérateur interne |
| D2 | Le voyageur peut-il agir hors de ses dates (J-1, J+1) ? | Non, fenêtre stricte à la minute ; l'accès aux **informations** reste ouvert après le départ, l'accès au **logement** non |
| D3 | Le propriétaire écrit-il ou lit-il seulement ? | Lire + consignes bornées ; jamais de porte |
| D4 | Canal de commande : intégration HA étendue (A) ou service générique (B) ? | A, avec une liste fermée de capacités |
| D5 | Le pilotage passe-t-il par la passerelle parc ou directement box → box ? | Direct v2 → box en WireGuard, la passerelle n'a pas à relayer des commandes HA |

## Architecture en trois couches

```text
LCD (v2, SvelteKit)                        Box (HA local)
┌────────────────────────┐                 ┌──────────────────────────┐
│ écrans par profil      │  HTTPS + WG     │ intégration lcd          │
│ /hote/ha               │ ───────────────▶│   lcd.commander          │
│ /proprio/ha            │                 │ script de garde          │
│ /voyageur/ha           │◀─────────────── │ automatisations locales  │
│ autorisation + audit   │  webhook HMAC   │                          │
└────────────────────────┘                 └──────────────────────────┘
```

- **LCD décide** : qui, sur quel logement, quelle capacité, à quel moment.
- **HA exécute** : la commande et sa garde locale.
- **HA informe** : chaque geste local produit un événement, même s'il n'est pas passé par LCD.

## Modèle de permissions

Table `permissions_ha` :

| Colonne | Type | Rôle |
|---|---|---|
| `id` | uuid | PK |
| `tenant_id` | uuid | RLS |
| `logement_id` | uuid | sur quel appartement |
| `profil` | text | `admin` \| `gestionnaire` \| `proprietaire` \| `voyageur` |
| `capacite` | text | liste fermée (voir ci-dessous) |
| `cible` | text | nom logique (`clim_salon`, `chauffage`, `lumieres`, `porte_hall`) |
| `limites` | jsonb | `{min, max, pas, dureeMaxMin, plageHoraire}` |
| `source` | text | `role` (propriétaire) ou `sejour` (voyageur) |

**Capacités fermées** :

| Capacité | admin | gestionnaire | propriétaire | voyageur |
|---|---|---|---|---|
| `lire_etat` | ✓ | ✓ | ✓ | ✓ (son logement) |
| `consigne_clim` | ✓ | ✓ | ✓ borné | ✓ borné |
| `consigne_chauffage` | ✓ | ✓ | ✓ borné | ✓ borné |
| `lumieres` | ✓ | ✓ | — | ✓ |
| `ouvrir_porte` | ✓ | ✓ | — | ✓ |
| `scenario` | ✓ | ✓ | — | ✓ (liste blanche) |
| `diagnostic` | ✓ | — | — | — |

Un service HA libre (`domaine.service` arbitraire) n'est **jamais** exposé.

## Fenêtre d'accès du voyageur (correction majeure)

Le jeton voyageur (`v2/src/lib/voyageur-token.ts`) dure **60 jours fixes** et ne
porte **aucune** date de séjour. Tel quel, un voyageur peut agir sur le logement
bien avant son arrivée et bien après son départ.

La brique correcte existe déjà : `fenetreAcces()` dans
`v2/src/domain/acces-serrure.ts`, avec `HEURE_ARRIVEE_DEFAUT = "15:00"` et
`HEURE_DEPART_DEFAUT = "11:00"`, bornes incluses.

### Règle à appliquer

| Instant | Logement (clim, lumières, porte, scénarios) | Informations (guide, factures, avis) |
|---|---|---|
| avant `valideDe` | **refusé** | autorisé |
| de `valideDe` à `valideA` | autorisé | autorisé |
| après `valideA` | **refusé** | autorisé |

### Où vit la validité

**Jamais dans le jeton.** Le jeton porte l'identité (`reservationId`), pas la
validité temporelle. La fenêtre est résolue **à chaque requête** depuis la
réservation. Sinon une prolongation oblige à réémettre un lien, et une
annulation laisse un jeton valide.

### Deux niveaux de capacité

`lecture_sejour` (toujours accordé au voyageur identifié) et
`action_sejour` (seulement dans la fenêtre). Chaque route vérifie le niveau
qu'elle exige ; masquer un bouton ne suffit pas.

## Phases

### Phase 1 — Vocabulaire et contrat (½ j)

- Trancher D1 : ajouter `gestionnaire` à `ROLES_UTILISATEUR`, avec libellé et matrice d'accès.
- Étendre `RuntimeBox` : `lire(boxId, entites[])` et
  `commander(boxId, capacite, cible, valeur)`. La lecture est ajoutée au
  port existant, pas dans un second port : c'est la même box, la même
  configuration (voir `analyze.md` C3).
- Figer la liste des capacités dans `src/domain/ha/capacites.ts`.
- Écrire le contrat `contracts/commande-ha.contract.md`.

**Sortie** : contrat écrit, aucun code métier.

### Phase 2 — Permissions et résolution (2 j)

- Migration `0123_permissions_ha.sql` : table + RLS + index `(tenant_id, logement_id, profil)`.
- Résolution propriétaire : `logement_proprietaires` avec `statut='actif'` et dates valides.
- Résolution voyageur : `reservation` du jeton, **dates du séjour** (voir étude §2 — le jeton actuel ne les porte pas).
- Fonction pure `capacitesPour(profil, logement, instant)` + tests des 4 profils × 7 capacités × 3 cas temporels.

### Phase 3 — Canal LCD → HA (3 j)

- Étendre l'intégration `custom_components/lcd` avec le service `lcd.commander` :
  - schéma fermé `capacite` + `cible` + `valeur` + `logement` + `acteur` + `ref` ;
  - résolution de la cible dans un mapping versionné de la box (`capacites.yaml`) ;
  - appel du script de garde ou directement du service HA selon la capacité ;
  - retour d'un verdict structuré (même forme que `ouvrir_garde`).
- Ajouter `RuntimeBox.commander` et son implémentation HTTP.
- `ref` idempotent obligatoire, TTL 24 h comme la passerelle.

### Phase 4 — Canal HA → LCD (1 j)

- Ajouter les types d'événements `etat.*` au webhook signé (déjà en place pour `porte.ouverture`).
- Un geste local (bouton mural, automatisation) émet un événement `etat.clim` / `etat.lumiere`.
- LCD met à jour son cache et le journal.

### Phase 5 — Écrans par profil (3 j)

| Profil | Route | Contenu |
|---|---|---|
| Admin | `/hote/ha` | tous les logements, diagnostic, capacités complètes |
| Gestionnaire | `/hote/ha` filtré | logements confiés, clim/chauffage/lumières/scénarios |
| Propriétaire | `/proprio/ha` | son logement, lecture + consignes bornées |
| Voyageur | `/voyageur/ha` | pendant les dates, clim/lumières/porte |

Chaque écran affiche la donnée et son **âge**, la capacité utilisée et l'issue.

### Phase 6 — Fiabilité et performance (2 j)

Voir l'étude `etude-critique.md` §Fiabilité. Points structurants :
- lecture : cache 30 s par logement, timeout 5 s ;
- écriture : une seule tentative, `ref` idempotent, jamais de rejeu réseau ;
- HA autonome : aucune automatisation locale ne dépend de LCD ;
- mesure : 150 logements × 4 profils, 1 000 lectures, seuils de latence documentés.

## Estimation

**15 jours**, dont 3 pour la phase 3, 2 pour la fenêtre voyageur et ses
tests, 1 pour la vérification d'effet et 1 pour le repli. Voir
`etude-critique.md` §8 : le plan initial à 11 jours ne couvrait ni la
fenêtre temporelle ni la vérification d'effet. Phases 1 et 2 bloquantes ; 4, 5 et 6 parallélisables après la 3.

## Hors périmètre

- Le remplacement de l'UI HA : HA reste l'interface locale.
- Le contrôle d'appareils non exposés par les packages LCD (objets personnels du propriétaire).
- Les commandes libres `domaine.service` : jamais.
