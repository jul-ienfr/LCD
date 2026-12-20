# Plan d'implémentation : 011 - Optimisation de l'architecture, fiabilité et conformité 2026

**Branche**: `v2` (branche de travail du dépôt LCD) | **Date**: 2026-12-11 | **Spec**: [spec.md](./spec.md)
**Entrée**: `specs/011-optimisation-architecture-2026/spec.md`

## Résumé

011 ne change pas la stack. Il fait quatre choses, dans cet ordre : (1) prouver la bascule sur le serveur réel (005, US1) ; (2) séparer le worker de fond du web et passer les photos sur S3 via le SDK officiel (US2) ; (3) découper les deux fonctions géantes désignées par le diagnostic Archify et casser les deux cycles (US3) ; (4) brancher la conformité 2026 portée par le SaaS lui-même — facturation électronique intégrée sans plateforme agréée externe, enregistrement location courte durée et export d'activité (US4) — puis solder le LCP `/reserver` et verrouiller la qualité par Archify en CI (US5). US6 trace les options différées avec leurs seuils.

## Contexte technique

**Langage/Version**: TypeScript strict, SvelteKit 3 / Svelte 5, Vite 8, Node 24 LTS (`>=24 <27` dans `v2/package.json`)
**Dépendances principales (conservées)**: Drizzle ORM 0.45, PostgreSQL 18, Better Auth 1.7, Zod 4, Tailwind 4, Bits UI ; ajout ciblé `@aws-sdk/client-s3` (US2)
**Stockage**: PostgreSQL (RLS par tenant, rôle `lcd_app`), photos sur volume local en dev, S3-compatible européen en production
**Tests**: Vitest (unitaire/intégration/ops/CI), Playwright e2e js et sans-js, Lighthouse sur build de production, Archify code-analysis en CI
**Plateforme cible**: VPS UE Docker Compose (ADR-06) ; pilote Northflank seulement pré-encaissement (ADR-07)
**Objectifs de performance**: Lighthouse mobile `/reserver` ≥ 95, LCP ≤ 2,5 s ; p95 listes < 800 ms à 150 logements (hérité 006 SC-007)
**Contraintes**: mono-instance au go-live ; runtime sans connexion owner (migrations par conteneur `tools`) ; aucun nouveau cycle ni fonction > complexité 25 après découpage ; **facturation électronique intégrée au SaaS, sans plateforme agréée externe** (décision du 2026-12-11)
**Échelle/Scope**: pilote 1-2 logements, cible 20-150 biens, multi-tenant métier

## Vérification de la constitution

Garde-fous du dépôt (mêmes que 006) :

- **Preuve avant déclaration** : une tâche n'est cochée qu'avec code + test/commande datés dans `docs/registres/etat-reel.md`.
- **Pas de faux vert** : les constats Archify acceptés en baseline restent visibles (rouge) jusqu'à retrait.
- **Changements bornés** : pas de substitution de stack sans ADR chiffrée (FR-019) ; pas de Redis/Elasticsearch/bus.
- **Secrets** : jamais en clair dans le dépôt ; `MIGRATION_DATABASE_URL` vide côté `web`/`worker`.

## Structure du projet

### Documentation (cette feature)

```
specs/011-optimisation-architecture-2026/
├── spec.md
├── plan.md
├── tasks.md
└── diagnostic-archify-2026-12-11.md   (à créer : résumé du diagnostic, baseline de départ)
```

### Code source (zones touchées, par US)

```
v2/
├── compose.prod.yml                  # US2 : service worker, retranchement web
├── Dockerfile                        # US2 : commande worker (même image)
├── src/lib/server/
│   ├── outbox-jobs.ts                # US2/US3 : drainage par le worker, cycle cassé
│   ├── fournisseur-outbox.ts         # US3 : cycle cassé
│   ├── stockage.ts                   # US2 : backend S3 via SDK officiel
│   └── signature-s3.ts               # US2 : remplacé par @aws-sdk/client-s3 (ou tests vecteurs inchangés)
├── src/application/use-cases/
│   └── synchroniser-fournisseur.ts   # US3 : découpé par fournisseur/événement
├── src/routes/hote/rapports/         # US3 : load découpé en agrégations
├── src/domain/identite-site.ts       # US3 : cycle domaine/apparence cassé
├── src/domain/apparence/types.ts     # US3 : types partagés déplacés dans un noyau
├── src/lib/i18n/                     # US3 : catalogues découpés par domaine, chargement à la langue
├── src/lib/server/facturation-electronique.ts  # US4 : NOUVEAU module intégré (formats, statuts, audit)
├── src/domain/facture.ts             # US4 : statuts de cycle électronique
├── src/infrastructure/db/schema.ts   # US4 : numéro d'enregistrement STR, statuts factures électroniques
└── src/routes/hote/logements/        # US4 : blocage publication, champ enregistrement
.github/workflows/v2-ci.yml           # US5 : job Archify avec baseline
.archify/                             # diagnostic 2026-12-11 (baseline de départ, non versionnée ou ignorée selon décision T-25)
```

**Décision de structure** : conserver `domain -> application -> infrastructure -> routes/lib`. Le worker n'est pas un nouveau monorepo : c'est la même image avec une autre commande, qui exécute les mêmes handlers d'outbox et de planificateurs déjà testés (006).

## Cartographie FR → preuve (cible)

| FR | Preuve attendue | US |
|---|---|---|
| FR-001/002/003 | ADR contresigné daté ; preuves 005 T050-T058 archivées ; restauration RTO/RPO mesurée | US1 |
| FR-004/005 | `compose.prod.yml` service `worker` ; test d'arrêt/redémarrage sans perte ; journal côté worker | US2 |
| FR-006 | Contrat S3 vert via `@aws-sdk/client-s3` ; préflight refuse S3 incomplet | US2 |
| FR-007 | Aucun changement mono-instance ; ADR si dépassement | US2 |
| FR-008 | `load` rapports : complexité ≤ 25 (Archify) + tests d'agrégations verts | US3 |
| FR-009 | Orchestrateurs par fournisseur ; rejeu idempotent prouvé par test | US3 |
| FR-010/011 | Archify : 0 `coupling/cycle`, 0 `coupling/import-cycle` sur `v2/src` | US3 |
| FR-012 | Aucun catalogue > 1 500 lignes ; test de chargement à la langue (budget) | US3 |
| FR-013/014 | Facture test produite par le module intégré, statuts suivis, import entrant ; tenant étranger non bloqué | US4 |
| FR-015/016 | Blocage publication sans numéro (commune à enregistrement) testé ; export mensuel produit | US4 |
| FR-017 | Lighthouse `/reserver` mobile ≥ 95, LCP ≤ 2,5 s ; gates 004 verts | US5 |
| FR-018 | Job CI Archify + baseline ; rouge prouvé sur réintroduction de cycle | US5 |
| FR-019 | Aucune dépendance ajoutée hors `@aws-sdk/client-s3` sans ADR | transversal |
| FR-020 à 023 | Notes de décision datées avec seuils (base PITR, Paraglide, Capacitor, Node 26) | US6 |

## Ordre d'exécution et gates

| Gate | Condition | Débloque |
|---|---|---|
| G1 | ADR signé, `/api/ready` public vert, e-mail réel, restauration et rollback prouvés (005) | US2 en production réelle |
| G2 | Worker séparé, reprise sans perte, S3 SDK en production | US3/US4 sur environnement réel |
| G3 | Archify : 0 cycle, fonctions ≤ 25 ; suite verte | US5 baseline CI propre |
| G4 | Facturation électronique interne + enregistrement STR prouvés en e2e | recette 005 signable |
| G5 | Lighthouse `/reserver` ≥ 95 ; job CI Archify vert sur baseline | clôture 011 |
| G6 | US6 : seuils et décisions tracés | backlog futur cadré |

Parallélisme : US3-local (découpages, cycles) et US5-CSS peuvent avancer avant G1 sur le poste de dev ; US4 peut être construite en local avec fixtures, mais sa preuve finale exige G2. US1 dépend de l'exploitant (signature, domaine, SMTP) — c'est le chemin critique, comme pour 005.

## Risques / points de vigilance

- **Recette 005 en retard** : US1 hérite des signatures et accès externes de 005 ; 011 ne doit pas masquer ce retard derrière du code.
- **Cycle domaine/apparence** : déplacer des types dans un noyau touche de nombreux imports ; faire par petits commits avec `typecheck` + suite à chaque étape.
- **Découpage rapports** : le `load` actuel fait 2 337 lignes ; extraire bloc par bloc derrière les tests existants, jamais en réécriture unique.
- **Facturation interne sans PA** : décision actée le 2026-12-11 ; le risque n'est plus le raccordement à un prestataire mais la correction des formats et des mentions par pays — valider chaque format avec des fixtures officielles avant mise en production.
- **STR 2024/1028** : texte applicable en France à revérifier et dater avant tout code (FR-015) ; ne pas construire sur une hypothèse.
- **Baseline CI** : adopter la baseline après US3 (0 cycle) pour ne pas graver la dette ; avant US3, le job tourne en mode informatif (`--fail-on never`).

## Vérification exécutée pour ce plan

- Diagnostic Archify `code-analysis check v2/src --language ts` (2026-12-11) : 1 257 fichiers, verdict `attention`, 237 constats (1 erreur cycle, 72 avertissements dont 213 fonctions en complexité, 164 infos) — sortie dans `.archify/code-analysis-src-20261211/`.
- Diagramme d'architecture livré : `.archify/architecture-lcd-v2-20261211-110412/lcd-v2-architecture.html` (toutes les gates Archify passées).
- Aucun code de production modifié par cette passe : uniquement les artefacts de spec 011.
