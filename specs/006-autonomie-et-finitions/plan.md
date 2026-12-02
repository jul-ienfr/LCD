# Plan d'implémentation : 006 - Autonomie d'exploitation, fiabilité et finitions produit

**Branche**: `main` (travail courant, artefacts SpecKit formalisés sur la branche active) | **Date**: 2026-05-15 | **Spec**: [spec.md](./spec.md)
**Entrée**: `specs/006-autonomie-et-finitions/spec.md`

## Résumé

La spec 006 consolide l'exploitation autonome, la fiabilité à l'échelle, la boucle de preuve terrain, les finitions UX transverses et des modules métier complémentaires. L'essentiel des FR est déjà implémenté dans `v2/` (supervision, planificateur, outbox, disjoncteur fournisseur, idempotence Stripe, rétention, centre de notifications, confirmation destructive, anti-doublon, i18n statuts, modules tenant). Ce plan formalise la couverture SpecKit restante : traçabilité FR → code/tests, tâches vérifiables, et preuves exécutables sans empiéter sur le travail i18n en cours.

## Contexte technique

**Langage/Version**: TypeScript strict (SvelteKit 2 / Svelte 5, Node 24, pnpm)  
**Dépendances principales**: Drizzle ORM, PostgreSQL 17, Vitest 5, Playwright, Caddy, Docker Compose, Pino, Sentry optionnel  
**Stockage**: PostgreSQL (schéma `v2/src/infrastructure/db/schema.ts`), fichiers locaux/S3 selon configuration  
**Tests**: `vitest run` (unitaire/intégration/ops/CI), `playwright` e2e, workflows GitHub Actions  
**Plateforme cible**: VPS Linux Docker Compose (mono-instance au go-live)  
**Type de projet**: application web monorepo `v2/`  
**Objectifs de performance**: p95 < 800 ms sur listes 150 logements / 2 ans (SC-007) ; aucune perte de job critique au redémarrage (FR-025)  
**Contraintes**: pas de multi-instance requis au go-live ; aucune action destructive sans confirmation ; pas de secret en clair dans le dépôt  
**Échelle/Scope**: 20–150 biens, exploitation mono-tenant technique / multi-tenant métier, surfaces staff + presta + voyageur + publiques

## Vérification de la constitution

La constitution `.specify/memory/constitution.md` est un gabarit non renseigné dans ce dépôt. Les garde-fous appliqués sont ceux du dépôt :

- **Pas de régression** : ne pas modifier les fichiers i18n/public en cours d'édition par l'autre agent.
- **Preuve avant déclaration** : chaque tâche marquée faite doit pointer vers code + test/commande.
- **Pas de faux vert** : les 15 échecs Vitest ergonomie/i18n liés au rollout NL en cours sont signalés, non masqués.
- **Changements bornés** : uniquement artefacts SpecKit 006 et vérifications en lecture/exécution ciblée.

## Structure du projet

### Documentation (cette feature)

```
specs/006-autonomie-et-finitions/
├── spec.md
├── plan.md
├── tasks.md
├── ecarts-004.md
└── checklists/
```

### Code source (répertoires concernés)

```
v2/
├── src/
│   ├── domain/                 # disjoncteur, jobs-outbox, maintenance, modules-tenant
│   ├── application/            # cas d'usage supervision/exploitation
│   ├── infrastructure/db/      # schéma, repositories, migrations
│   ├── lib/server/             # registre-taches, cadences, alertes, retention, fournisseur-sync,
│   │                           # evenements-stripe, api-erreurs, confirmation, metriques-exploitation
│   ├── lib/                    # i18n-statut, i18n-confirmation, client/soumissions
│   └── routes/                 # supervision, api/cron, espace presta/hote/voyageur
├── tests/
│   ├── domain/
│   ├── lib/
│   ├── routes/
│   ├── ops/
│   ├── infrastructure/
│   ├── ergonomie/
│   └── ci/
├── e2e/
└── .github/workflows/          # v2-ci, v2-backup, v2-moniteur-externe, v2-verif-*
```

**Décision de structure** : conserver la structure existante `domain -> application -> infrastructure -> routes/lib`. Les évolutions 006 sont des extensions ciblées, pas une refonte.

## Cartographie FR → preuve

| FR | Statut | Preuve code | Preuve test/ops |
|---|---|---|---|
| FR-001 | Implémenté | `v2/src/lib/server/registre-taches.ts`, `v2/src/lib/server/cadences-taches.ts` | `v2/tests/lib/server/cadences-regles.test.ts`, `v2/tests/routes/journaliser-tache.test.ts` |
| FR-002 | Implémenté | `v2/src/lib/server/planificateur-exploitation.ts`, `v2/src/routes/supervision/taches/` | `v2/tests/lib/server/briques-supervision.test.ts` |
| FR-003 | Implémenté | `v2/src/lib/server/alertes-exploitation.ts` | `v2/tests/lib/server/briques-supervision.test.ts` |
| FR-004 | Implémenté | `v2/docker-compose.yml` profil supervision, routes `/supervision` | `v2/tests/ops/supervision-compose.test.ts` |
| FR-005 | Implémenté | `.github/workflows/v2-moniteur-externe.yml` | `v2/tests/ops/moniteur-externe.test.ts` |
| FR-006 | Implémenté | `.github/workflows/v2-backup.yml`, scripts backup | `v2/tests/ops/sauvegarde-hors-site.test.ts` |
| FR-007 | Implémenté | script sauvegarde photos/couverture | `v2/tests/ops/sauvegarde-photos.test.ts` |
| FR-008 | Implémenté | `.github/workflows/v2-verif-restauration.yml` | `v2/tests/ops/verification-restauration.test.ts` |
| FR-009 | Implémenté | preuves restauration périodique / scripts ops | `v2/tests/ops/verification-restauration.test.ts` |
| FR-010 | Implémenté | script déploiement/rollback | `v2/tests/ops/retour-arriere-deploiement.test.ts` |
| FR-011 | Implémenté | `.github/workflows/dependabot-auto-merge.yml`, CI | `v2/tests/ci/workflows.test.ts` |
| FR-012 | Implémenté | `v2/src/lib/server/env-production.ts`, `/secrets` | `v2/tests/lib/env-exemple.test.ts` |
| FR-013 | Implémenté | `v2/.env.example`, schéma env | `v2/tests/lib/env-exemple.test.ts` |
| FR-014 | Implémenté | seuils/cadences configurables | `v2/tests/lib/server/cadences-regles.test.ts` |
| FR-015 | Implémenté | `v2/src/lib/server/retention.ts` (10 familles) | `v2/tests/lib/server/briques-supervision.test.ts` |
| FR-016 | Implémenté | `v2/src/routes/supervision/journaux/` | `v2/tests/lib/server/briques-supervision.test.ts` |
| FR-017 | Implémenté | `v2/src/lib/server/maintenance.ts`, `/supervision/maintenance` | `v2/tests/domain/maintenance.test.ts` |
| FR-018 | Implémenté | bootstrap tenant/admin interface | couverture routes/supervision existante à confirmer par test ciblé |
| FR-019 | Implémenté/partiel doc | `v2/src/lib/server/metriques-exploitation.ts` | preuve scraper/documentation à garder explicite |
| FR-020 | Implémenté | `v2/src/lib/server/api-erreurs.ts`, pages erreur | tests API/erreur existants |
| FR-021 | Implémenté | propagation request-id middleware/hooks | `v2/src/hooks.server.ts` + tests hooks |
| FR-022 | Implémenté | `v2/src/lib/server/fournisseur-sync.ts`, `v2/src/domain/disjoncteur.ts` | `v2/tests/domain/disjoncteur.test.ts` |
| FR-023 | Implémenté | pause/disjoncteur + alerte | `v2/tests/domain/disjoncteur.test.ts`, tests fournisseur |
| FR-024 | Implémenté | `v2/src/lib/server/evenements-stripe.ts` | tests routes/webhooks stripe |
| FR-025 | Implémenté | `v2/src/domain/jobs-outbox.ts`, `v2/src/lib/server/outbox-jobs.ts` | tests outbox/fournisseur |
| FR-026 | Implémenté | repositories paginés SQL | tests repositories/routes listes |
| FR-027 | Implémenté | corrections N+1 ciblées | tests/perf ciblés selon module |
| FR-028 | Implémenté | `v2/src/lib/server/cache-http.ts` | `v2/tests/lib/server/cache-http.test.ts` |
| FR-029 | Implémenté | gestion erreurs API | tests routes API |
| FR-030 | Partiel CI | `vitest.config.mts` seuils, workflows CI | `v2/tests/ci/workflows.test.ts` |
| FR-031-037 | Implémenté | missions/preuves/pointage/score | tests domaine/missions/e2e presta |
| FR-038 | Implémenté | espace presta, i18n-presta, layout | tests ergonomie presta/e2e |
| FR-039 | Implémenté | `v2/src/lib/server/confirmation.ts` | `v2/tests/lib/server/confirmation.test.ts` |
| FR-040 | Implémenté | `v2/src/lib/client/soumissions.ts`, anti-doublon | `v2/tests/ergonomie/anti-doublon.test.ts` (impacté par rollout NL en cours) |
| FR-041 | Implémenté | formulaires `fail` + conservation valeurs | tests routes/formulaires |
| FR-042 | Implémenté | centre notifications | tests notifications |
| FR-043 | Implémenté | préférences utilisateur | `v2/tests/ergonomie/preferences.test.ts` (impacté par rollout NL en cours) |
| FR-044 | Implémenté | `v2/src/lib/i18n-statuts.ts`, ARIA/régions live | tests i18n/accessibilité |
| FR-045 | Partiel | indicateur hors-ligne voyageur/presta selon surfaces | e2e/offline à confirmer |
| FR-046 | Implémenté | gestion `?lang=` layout/hooks | tests i18n/langue |
| FR-047 | Suivi | `specs/006-autonomie-et-finitions/ecarts-004.md` | tests ergonomie ciblés |
| FR-048-053 | Implémenté/partiel selon module | dépenses, annuaire, escalade, zones, FEC, RGPD | tests domaine/routes dédiés |
| FR-054-058 | Décision | registre `a-trancher` / T-14 | pas d'implémentation implicite |
| FR-059 | Implémenté | `src/domain/configuration-portable.ts`, `src/lib/server/configuration-portable.ts`, `/api/exports/configuration`, `/hote/reglages-groupe/configuration` | `tests/domain/configuration-portable.test.ts`, `tests/routes/configuration-portable.test.ts` |

## Risques / points de vigilance

- **Travail parallèle i18n NL** : 15 tests Vitest échouent actuellement dans `tests/ergonomie/*i18n*`, `anti-doublon`, `preferences`, `vitrine-primitives`. Ne pas les corriger tant que le rollout NL n'est pas stabilisé ou explicitement pris en charge.
- **FR-018/FR-019/FR-030/FR-045** : marqués partiels/à confirmer car la preuve est plus opérationnelle qu'unitaire. Les tâches doivent rester honnêtes.
- **Mono-instance** : le rate limiter/disjoncteur en mémoire reste acceptable au go-live mais doit rester documenté.

## Vérification exécutée

- Cartographie statique des modules 006 dans `v2/src` et `v2/tests`.
- `vitest run` complet : **2478 pass, 15 fail, 5 skip** (échecs concentrés sur le rollout NL en cours, hors périmètre de cette formalisation).
- Aucun fichier i18n/public modifié par cette passe.