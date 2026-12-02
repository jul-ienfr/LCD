# Implementation Plan: Intercom Ring et portes — appairage logement / box / porte

**Branch**: `007-intercom-ring-lcd` | **Date**: 2026-12-01 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `/specs/007-intercom-ring-lcd/spec.md`

---

## Summary

Ajouter à LCD le rattachement **site → intercom → porte → logements**, et une opération d'ouverture adressée par `(logement_id, porte_id)` qui passe par le port `RuntimeBox` existant. Le talk et la politique de garde restent dans les dépôts HA (RING et SysriX) ; cette feature ne livre que le modèle de données, l'autorisation, la résolution d'adresse et l'audit.

La forme technique est : quatre tables (`sites`, `intercoms`, `portes`, `portes_logements`), un port applicatif `PorteRepository` + un service `ouvrirPorte`, deux routes staff, une route de webhook entrant signé, et la fin de `BOX_RUNTIME_CONFIG` comme source de vérité au profit de la table `sites`.

Le changement le plus structurant est que **la topologie demandée cesse d'être un choix** : un hall partagé et un intercom par logement sont deux remplissages de la même jointure `portes_logements`. Aucune branche conditionnelle, aucun champ discriminant.

## Technical Context

**Language/Version**: TypeScript 5.x / SvelteKit 3 / Svelte 5 (dépôt `v2/`), Drizzle ORM, PostgreSQL.

**Primary Dependencies**:

| Dépendance | Version | Rôle | Contrainte |
|---|---|---|---|
| SvelteKit | 3 (dépôt `v2/`) | routes, SSR | aligné sur l'existant |
| Drizzle ORM + migrations | existant, 122 migrations (dernière `0121`) | schéma | migration 0122 à créer |
| `RuntimeBox` (`v2/src/application/ports/runtime-box.ts`) | existant | appel box | déjà écrit, jamais instancié hors tests |
| PostgreSQL RLS | existant (`withTenant()`) | isolation | obligatoire sur les 4 nouvelles tables |
| HA via `ring_sprechanlage` v0.1.0 (`f6a7cae`) | épinglé au commit | talk | hors périmètre, seule la présence est supposée |
| RING `ha/scripts/unlock_guarded.yaml` | commit `f2951cd` | garde | nécessite un service d'entrée paramétré (tâche séparée, dépôt RING) |

**Storage**: PostgreSQL, 4 tables + 1 colonne sur `logements`. `audit_logs` accueille l'audit d'ouverture sans changement de schéma.

**Testing**: `npm run check`, `npx vitest run`, `npm run build`, `npm run db:check` dans `v2/` (obligatoires, constitution IV). Tests d'autorisation en intégration avec deux tenants ; tests unitaires sur le service `ouvrirPorte` avec un `RuntimeBox` factice.

**Target Platform**: VPS Linux, Node. Pas de dépendance à une box réelle pour les tests : le port `RuntimeBox` est substitué.

**Project Type**: web application (SvelteKit), ajout dans `v2/`.

**Performance Goals**: résolution `(logement, porte)` en une requête indexée ; ouverture perçue < 2 s hors latence box. Aucune contrainte de débit : quelques dizaines d'ouvertures par jour.

**Constraints**:

- Aucun `entity_id` HA ne doit apparaître dans `v2/src` (SC-004). La traduction vit dans la configuration de la box, hors code.
- Aucun jeton de box en clair en base ni dans un log (FR-016). Le chiffrement existant (`v2/src/lib/server/chiffrement.ts`) est réutilisé.
- L'échec réseau ne doit pas être rejoué (FR-011) : le comportement du port actuel (`runtime-box-http.ts`) est déjà correct pour les commandes et doit être conservé.
- La migration doit rester rétrocompatible : `BOX_RUNTIME_CONFIG` continue de fonctionner tant qu'aucun site n'est déclaré (FR-017).

**Scale/Scope**: 1 tenant au départ, 2 logements, 2 à 3 portes. Le modèle doit tenir 3 logements sur un hall sans changement de code (SC-007).

## Constitution Check

*GATE: évalué avant Phase 0, re-vérifié après Phase 1.*

| Principe | Portée | Statut |
|---|---|---|
| **I. Périmètre V2 uniquement** | Tout le code va dans `v2/` ; aucun script V1/lab n'est lancé | **PASS** — aucun fichier de `deploy/`, `lab/`, `web/` touché |
| **II. HTML-first et domaine pur** | `src/domain/` n'importe ni Drizzle ni HTTP | **PASS avec condition C1** |
| **III. Sécurité et isolation tenant** | `tenant_id` depuis la session, RLS, `withTenant()` | **PASS avec condition C2** |
| **IV. Qualité vérifiable** | Test, plan de retrait, doc pour chaque brique | **PASS** — plan de retrait au § Complexity Tracking |
| **V. Accessibilité et i18n progressif** | 5 langues, aucune chaîne en dur | **PASS avec condition C3** |

### Conditions

- **C1** — Le service `ouvrirPorte` doit vivre dans `src/application/` et ne recevoir que des types du domaine (`LogementId`, `PorteId`, `MotifRefus`). Le port `RuntimeBox` est injecté. Aucun import Drizzle dans `src/domain/`, aucun import `@/infrastructure` dans `src/application/`.
- **C2** — Les 4 tables portent `tenant_id` et une politique RLS. La vérification d'appartenance `(logement, porte)` est faite **en base**, dans la même requête que la résolution, pas en mémoire après coup : sinon un `box_id` valide d'un autre tenant reste atteignable.
- **C3** — Deux écrans staff (inventaire site/intercom/porte, association porte↔logements). Toutes les chaînes passent par le dictionnaire typé ; aucune chaîne allemande ou anglaise héritée de SysriX ne remonte en UI.

### Complexity Tracking

| Violation | Pourquoi c'est nécessaire | Alternative rejetée |
|---|---|---|
| Un service applicatif en plus du port `RuntimeBox` | Le port ne connaît que `boxId` et ne fait aucune autorisation ; y ajouter la vérification `(logement, porte)` mélangerait transport et règle métier | Faire l'autorisation dans l'adapter HTTP : impossible à tester sans réseau, et dupliquée à chaque appel |
| Une table `portes_logements` au lieu d'une colonne `logement_id` sur `portes` | Une porte de hall sert N logements (D2) ; une colonne forcerait N copies de la porte et N cooldowns concurrents | Colonne unique : interdit la topologie « Ring par site », explicitement demandée |

**Plan de retrait** : les 4 tables et la colonne sont additives. Suppression par une migration descendante (`0122` inverse), sans toucher `logements` ni `audit_logs`. `BOX_RUNTIME_CONFIG` reste lisible : retirer la feature ramène au comportement actuel sans perte.

## Project Structure

### Documentation (this feature)

```text
specs/007-intercom-ring-lcd/
├── spec.md              # ce qui et pourquoi
├── plan.md              # ce fichier
├── research.md          # Phase 0 — inconnues résolues ou marquées
├── data-model.md        # Phase 1 — entités, invariants, transitions
├── quickstart.md        # Phase 1 — vérifications exécutables
├── contracts/
│   ├── portes-api.contract.md      # surface API staff
│   └── ouverture.contract.md       # contrat d'ouverture et motifs
└── tasks.md             # Phase 2
```

### Source Code (repository root)

```text
v2/
├── drizzle/
│   └── 0122_sites_intercoms_portes.sql        # 4 tables + colonne logements.site_id
├── src/
│   ├── domain/
│   │   └── portes/
│   │       ├── porte.ts                       # types Porte, Intercom, Site, MotifRefus
│   │       └── politique-ouverture.ts         # décision pure : autorisé → motif
│   ├── application/
│   │   ├── ports/
│   │   │   └── portes-repository.ts           # interface (lecture + résolution)
│   │   └── services/
│   │       └── ouvrir-porte.ts                # orchestration : autorisation, box, audit
│   ├── infrastructure/
│   │   ├── db/
│   │   │   ├── schema.ts                      # +4 tables, +1 colonne
│   │   │   └── repositories/
│   │   │       └── portes-repository.ts       # implémentation Drizzle + RLS
│   │   └── adapters/
│   │       └── runtime-box-http.ts            # inchangé, seul l'injecteur change
│   ├── lib/server/
│   │   └── sites-config.ts                    # résolution box : table d'abord, env en repli
│   └── routes/
│       ├── hote/portes/                       # inventaire + associations
│       │   ├── +page.server.ts
│       │   └── +page.svelte
│       └── api/
│           ├── portes/ouvrir/+server.ts       # POST (logement_id, porte_id)
│           └── ha/evenements/+server.ts       # POST webhook entrant signé
└── tests/
    ├── domain/portes/
    ├── application/ouvrir-porte.test.ts
    ├── infrastructure/portes-repository.test.ts
    └── contract/portes-api.test.ts
```

**Structure Decision**: le code vit dans `v2/`, en respectant l'architecture ports/adapters déjà en place (`src/application/ports/`, `src/infrastructure/adapters/`). Le domaine `portes/` est isolé pour que la règle d'autorisation soit testable sans base ni réseau.
