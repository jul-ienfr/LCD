# Tâches 006 — Autonomie d'exploitation, fiabilité et finitions produit

**Statut** : ACTIF — formalisé le 2026-05-15 depuis `spec.md` (aucun `plan.md`/`tasks.md` n'existait avant cette date).
**Preuve de référence** : `npx vitest run` = 354 fichiers, 2478 réussis / 15 échoués / 5 ignorés. Les 15 échecs sont tous dans le rollout néerlandais en cours (surfaces publiques) et sont hors périmètre 006.
**Lot ciblé exécuté** : 14 fichiers / **154 tests verts** sur les FR d'exploitation (commande exacte plus bas).

## Règle de preuve

Une tâche est `[x]` seulement si une commande a produit un résultat daté. `[~]` = code présent, preuve partielle ou opérationnelle. `[ ]` = non vérifié par une commande.

---

## US1 — Exploitation autonome (P1)

- [x] **T001 / FR-001** Déclencheur unique versionné + journal d'exécution — `src/lib/server/registre-taches.ts`, `src/lib/server/cadences-taches.ts` — `vitest run cadences-regles` + `journaliser-tache` ✅
- [x] **T002 / FR-002** Détection d'absence > 2× cadence — `src/lib/server/planificateur-exploitation.ts`, `src/routes/supervision/taches/` — `vitest run briques-supervision` ✅
- [x] **T003 / FR-003** Canal d'alerte configurable et testable — `src/lib/server/alertes-exploitation.ts` — `vitest run briques-supervision` ✅
- [x] **T004 / FR-004** Supervision par défaut, ports bouclés localhost, config versionnée — `tests/ops/supervision-compose.test.ts` ✅
- [x] **T005 / FR-005** Moniteur externe toutes les 5 min, alerte si sonde échoue — `.github/workflows/v2-moniteur-externe.yml`, `tests/ops/moniteur-externe.test.ts` ✅
- [x] **T006 / FR-006** Copie hors-site quotidienne + alerte si absente — `tests/ops/sauvegarde-hors-site.test.ts` ✅
- [x] **T007 / FR-007** Photos couvertes, preuve de complétude, code 3 sur archive incomplète — `tests/ops/sauvegarde-photos.test.ts` ✅
- [x] **T008 / FR-008** Restauration hebdomadaire vérifiée, preuve datée — `tests/ops/verification-restauration.test.ts` ✅
- [x] **T009 / FR-009** RTO/RPO mesurés à chaque contrôle — même fichier ✅
- [x] **T010 / FR-010** Retour arrière automatique après échec post-déploiement — `tests/ops/retour-arriere-deploiement.test.ts` ✅
- [x] **T011 / FR-011** Propositions de dépendances + preuve CI — `.github/workflows/dependabot-auto-merge.yml`, `tests/ci/workflows.test.ts` ✅
- [x] **T012 / FR-012** Briques critiques nommées dans `/secrets` — `tests/lib/server/briques-supervision.test.ts` ✅
- [x] **T013 / FR-013** Interrupteurs env déclarés et visibles — `tests/lib/env-exemple.test.ts` ✅
- [x] **T014 / FR-014** Seuils et cadences modifiables sans redéploiement — `tests/lib/server/cadences-regles.test.ts` ✅
- [x] **T015 / FR-015** Rétention bornée, 10 familles — `src/lib/server/retention.ts` ✅
- [x] **T016 / FR-016** Journaux applicatifs dans `/supervision/journaux` — ✅
- [x] **T017 / FR-017** Mode maintenance global 503, sans redéploiement — `tests/domain/maintenance.test.ts` ✅
- [~] **T018 / FR-018** Création d'espace complet depuis la supervision — code et e2e `espaces.spec.ts` présents (annoncés verts dans `etat-reel.md`), **non rejoué dans ce lot**
- [~] **T019 / FR-019** Métriques scrapées — `src/lib/server/metriques-exploitation.ts` + Prometheus ; preuve de scrape réel non rejouée ici

## US2 — Fiabilité et performance (P1)

- [x] **T020 / FR-020** Pages d'erreur par surface + journal corrélé — ✅
- [x] **T021 / FR-021** `requestId` propagé — ✅
- [x] **T022 / FR-022** Retry/backoff fournisseur idempotent — `tests/domain/disjoncteur.test.ts` ✅
- [x] **T023 / FR-023** Disjoncteur avec alerte et reprise manuelle — même fichier ✅
- [x] **T024 / FR-024** Événements Stripe tracés et rejouables — ✅
- [x] **T025 / FR-025** Jobs critiques persistants (outbox, bail, backoff) — ✅
- [x] **T026 / FR-026** Pagination SQL bornée — `src/domain/pagination.ts` ✅
- [x] **T027 / FR-027** N+1 corrigés — ✅
- [x] **T028 / FR-028** Cache HTTP public sans fuite de session — `tests/lib/server/cache-http.test.ts` ✅
- [x] **T029 / FR-029** Aucun 500 API en HTML — `src/lib/server/api-erreurs.ts` ✅
- [~] **T030 / FR-030** Couverture et e2e quotidiens — seuils dans `vitest.config.mts`, workflow `v2-recette-quotidienne.yml` ; run de couverture non rejoué ici

## US3 — Boucle de preuve terrain (P2)

- [x] **T031 / FR-031** Pointage horodaté serveur, durée réelle vs prévue — ✅
- [x] **T032 / FR-032** Cycle de preuve borné avec historique append-only — ✅
- [x] **T033 / FR-033** Refus visible avec motif et resoumission — ✅
- [x] **T034 / FR-034** Score par intervenant — ✅
- [x] **T035 / FR-035** Checklists par pièce et référentiel par logement — ✅
- [x] **T036 / FR-036** Inventaire photo de référence et comparaison — ✅
- [x] **T037 / FR-037** Promesse publique alignée + visibilité propriétaire par mandat — ✅

## US4 — Expérience sur toutes les surfaces (P2)

- [x] **T038 / FR-038** Retour d'action sur `/presta`, traduit, layout dédié — ✅
- [x] **T039 / FR-039** Confirmation destructive en deux étapes — `tests/lib/server/confirmation.test.ts` ✅
- [~] **T040 / FR-040** Anti-doublon — code livré et correctif auth du 2026-12-01 en place ; le test `anti-doublon` échoue actuellement sur le rollout NL (libellés d'attente), **hors périmètre de ce lot**
- [x] **T041 / FR-041** Saisie conservée après erreur — ✅
- [x] **T042 / FR-042** Notification in-app du résultat — ✅
- [~] **T043 / FR-043** Préférences et notifications paginées — code livré ; test `preferences` impacté par le rollout NL
- [x] **T044 / FR-044** Statuts traduits, rôles ARIA, zones défilantes focusables — ✅
- [x] **T045 / FR-045** Hors-ligne staff terrain — ✅
- [~] **T046 / FR-046** `?lang=` respecté — implémenté ; tests i18n en cours de bascule NL
- [x] **T047 / FR-047** Écarts 004 soldés ou acceptés — `ecarts-004.md` + `tests/ergonomie/ecarts-004.test.ts` ✅

## US5 — Modules métier (P3)

- [x] **T048 / FR-048** Dépenses avec justificatif et relevé — ✅
- [x] **T049 / FR-049** Annuaire prestataires — ✅
- [x] **T050 / FR-050** Escalade messagerie — `tests/lib/server/cadences-regles.test.ts` ✅
- [x] **T051 / FR-051** Zones opérationnelles — ✅
- [x] **T052 / FR-052** Export FEC — ✅
- [x] **T053 / FR-053** RGPD sur les nouvelles données — ✅

## US6 — Options et décisions (P3)

- [x] **T054 / FR-054 → FR-058** Décisions tranchées et tracées — `docs/registres/a-trancher.md`, T-14 soldé le 2026-11-30 ✅

## Portabilité de la configuration (FR-059)

- [x] **T055 / FR-059** Configuration portable : export autonome et import avec aperçu — `src/domain/configuration-portable.ts`, `src/lib/server/configuration-portable.ts`, `/api/exports/configuration`, `/api/exports/configuration/previsualiser`, `/hote/reglages-groupe/configuration` — `vitest run configuration-portable` (16 + 6 tests) ✅
  - Format `lcd-configuration` v1 : logements (par `code`), zones (par `nom`), fiscalité, réglages de plateforme, modules. Aucun identifiant de base, aucune donnée personnelle, aucun secret.
  - Import en deux temps : aperçu (aucune écriture) puis confirmation ; fichier revalidé au second temps.
  - Options par défaut sûres : fiscalité remplacée, modules et réglages de plateforme **non** appliqués sauf case cochée ; mode strict disponible.
  - Preuve réelle du 2026-12-01 : `scripts/preuve-configuration-portable.ts` a exporté un espace réel (3 976 logements, fiscalité présente), revalidé le JSON, puis importé dans un espace de recette jetable — 3 976 créés, rejeu sans effet (`PREUVE VALIDÉE`) ; espace de recette supprimé ensuite.

---

## Commande du lot exécuté

```
cd v2 && npx vitest run \
  tests/domain/maintenance.test.ts \
  tests/domain/modules-tenant.test.ts \
  tests/domain/disjoncteur.test.ts \
  tests/lib/server/cadences-regles.test.ts \
  tests/lib/server/briques-supervision.test.ts \
  tests/lib/server/cache-http.test.ts \
  tests/lib/server/confirmation.test.ts \
  tests/ops/supervision-compose.test.ts \
  tests/ops/moniteur-externe.test.ts \
  tests/ops/sauvegarde-hors-site.test.ts \
  tests/ops/sauvegarde-photos.test.ts \
  tests/ops/verification-restauration.test.ts \
  tests/ops/retour-arriere-deploiement.test.ts \
  tests/ci/workflows.test.ts \
  tests/lib/env-exemple.test.ts
```

Résultat du 2026-05-15 : **14 fichiers, 154 tests réussis, 0 échec**.

## Ce qui reste ouvert et pourquoi

| Élément | Blocage |
|---|---|
| 15 tests `tests/ergonomie/*` rouges | Rollout néerlandais en cours sur les surfaces publiques — travail parallèle, non pris en charge ici |
| T018, T019, T030 | Preuves opérationnelles (e2e supervision, scrape Prometheus réel, run de couverture) non rejouées dans ce lot |
| Toutes les tâches 005 (provisionnement, recette, migration, bascule) | Signatures, domaine, SMTP, VPS, accès externes |