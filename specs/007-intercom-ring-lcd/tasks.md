# Tasks: Intercom Ring et portes — appairage logement / box / porte

**Input**: Design documents from `/specs/007-intercom-ring-lcd/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/`

**Tests**: la constitution LCD IV exige un test par brique nouvelle. Les tests sont donc **inclus** et obligatoires (`npm run check`, `npx vitest run`, `npm run build`, `npm run db:check`).

**Organization**: tâches groupées par histoire ; chaque histoire est livrable et testable seule.

## Format

`[ID] [P?] [Story] Description` — `[P]` = parallélisable (fichiers différents).

## Phase 1 — Setup (socle partagé)

- [x] **T001** [FR-001..005] Créer `v2/drizzle/0122_sites_intercoms_portes.sql` : 4 `CREATE TABLE` (`sites`, `intercoms`, `portes`, `portes_logements`), `ALTER TABLE logements ADD COLUMN site_id`, index et contraintes de `data-model.md` §2.
  - `CHECK (base_url LIKE 'https://%')`, `unique (site_id, device_api_id)`, `unique (site_id, code)`, PK composite `portes_logements`.
- [x] **T002** [FR-013, FR-015] Ajouter le bloc RLS de `0122` sur les 4 tables (modèle `0001_rls.sql` / `0118_zone_tenant.sql`) : `ENABLE ROW LEVEL SECURITY`, politique `tenant_id = current_setting('app.tenant_id')::uuid`, `GRANT` à `lcd_app`.
- [x] **T003** [FR-001..004] Ajouter les 4 tables + la colonne `siteId` dans `v2/src/infrastructure/db/schema.ts`, en respectant les types Drizzle existants.
- [x] **T004** [P] [FR-001..004] Types du domaine dans `v2/src/domain/portes/porte.ts` : `Site`, `Intercom`, `Porte`, `AssociationPorteLogement`, `MotifRefus` (union fermée de `data-model.md` §6).

**Checkpoint** : `npm run db:check` vert, les 4 tables existent, RLS active.

## Phase 2 — Fondations (bloquant toutes les histoires)

- [x] **T005** [P] [FR-008, FR-010] `v2/src/domain/portes/politique-ouverture.ts` : fonction pure `decider(resolution | null, confirme)` → `{ outcome, reason }`. Aucun import infrastructure.
- [x] **T006** [P] [FR-006, FR-016] `v2/src/application/ports/portes-repository.ts` : interface `resoudre(logementId, porteId)`, `listerPourLogement(logementId)`, `listerInventaire()`, `associer(porteId, logementIds)`.
- [x] **T007** [FR-006, FR-015, FR-018] `v2/src/infrastructure/db/repositories/portes-repository.ts` : implémentation Drizzle, requête unique de `data-model.md` §4, sous `withTenant()`.
- [x] **T008** [P] [FR-006, FR-015] Test `v2/tests/infrastructure/portes-repository.test.ts` : isolation tenant, porte autorisée / non autorisée, porte inactive, porte sans logement.

**Checkpoint** : `npx vitest run tests/infrastructure/portes-repository.test.ts` vert.

## Phase 3 — US1 : déclarer un site et son assistant (P1)

- [x] **T009** [US1] [FR-017] `v2/src/lib/server/sites-config.ts` : résolution `(tenant, boxId)` → config, table `sites` d'abord, repli `BOX_RUNTIME_CONFIG` (FR-017). Jeton lu via `chiffrement.ts`, jamais retourné.
- [x] **T010** [US1] [FR-001, FR-018] Route `GET/POST /hote/portes` côté site uniquement (création d'un site, lecture d'état via `RuntimeBox.etat()`).
- [x] **T011** [US1] Test : site créé → `enLigne: true` avec box factice joignable, `false` avec box éteinte (US1 scénario 1).
- [x] **T012** [US1] Test : deux tenants, lecture croisée impossible (US1 scénario 3).

**Checkpoint** : un site se crée et son état se lit.

## Phase 4 — US2 : déclarer un intercom et ses portes (P1)

- [x] **T013** [US2] [FR-002, FR-003] `POST /hote/portes` accepte la création d'un intercom (`deviceApiId`, `kind`, `libelle`) et d'une porte (`code`, `type`, `intercomDeviceApiId` | `scriptCible`, `guardProfile`).
- [x] **T014** [US2] Validation : `kind ∈ {audio, video}`, `type ∈ {gache_immeuble, gache_logement, portail}`, refus explicite sinon avec la liste des valeurs.
- [x] **T015** [US2] Refus d'un `deviceApiId` dupliqué sur le site (`409`), test dédié (US2 scénario 3).
- [x] **T016** [US2] Affichage honnête des capacités : un intercom `audio` annonce vidéo et snapshot indisponibles (US2 scénario 4, i18n ×5).
- [x] **T017** [US2] Test : intercom + porte créés, porte visible dans l'inventaire.

**Checkpoint** : un intercom et une porte se déclarent, y compris sans Ring (`scriptCible` seul, US6).

## Phase 5 — US3 et US5 : les deux topologies (P1 / P2)

- [x] **T018** [US3] [FR-004] `PUT /hote/portes/{id}/logements` : remplacement total, refus `hors_tenant` sans écriture.
- [x] **T019** [US3] [FR-018] Écran `v2/src/routes/hote/portes/+page.svelte` : inventaire + association porte↔logements, i18n ×5, cibles 44 px.
- [x] **T020** [US3] Test « Ring par site » : `hall` associé à `log1` + `log2` → 1 porte visible chacun, 0 pour un 3ᵉ (SC-002).
- [x] **T021** [US5] Test « Ring par logement » : 2 intercoms, 2 portes, 1 association chacune → visibilité croisée nulle (SC-005).
- [x] **T022** [US5] Test mixte : hall + 2 portes d'appartement → `log1` voit exactement 2 portes (US5 scénario 3).
- [x] **T023** [US5] Test SC-007 : ajout d'un 3ᵉ logement au hall → 1 insertion, 0 modification de code.

**Checkpoint** : les deux portées fonctionnent avec le même chemin de code, prouvé par 4 tests.

## Phase 6 — US4 : ouvrir une porte avec audit (P1)

- [x] **T024** [US4] [FR-007..011] `v2/src/application/services/ouvrir-porte.ts` : la séquence en 6 étapes de `contracts/ouverture.contract.md`, `RuntimeBox` injecté.
- [x] **T025** [US4] [FR-007, FR-010] `v2/src/routes/api/portes/ouvrir/+server.ts` : validation du corps, `confirme === true`, réponse `200` pour les refus métier.
- [x] **T026** [US4] [FR-012, FR-013] Écriture `audit_logs` : `action: "porte.ouverture"`, `cible`, `ref`, `payload {outcome, reason, source, boxId, dureeMs}` ; aucun secret (U-10).
- [x] **T027** [US4] Test : 20 demandes couvrant les 6 motifs → 20 lignes d'audit (SC-003).
- [x] **T028** [US4] Test FR-011 : échec réseau sur `executer` → une seule tentative, `outcome: failed`.
- [x] **T029** [US4] [FR-014] `POST /api/ha/evenements` : HMAC `sha256=<hex>` en temps constant, horodatage < 300 s, écriture `qui: "ha"` (FR-014).
- [x] **T030** [US4] Test : signature fausse → `401` sans écriture ; signature valide → `202` (U-08, U-09).

**Checkpoint** : ouverture + audit + événements entrants opérationnels.

## Phase 7 — Finitions et preuves

- [x] **T031** [P] `grep` de contrôle SC-004 : aucun `entity_id` dans `domain/` ni `application/services/`.
- [x] **T032** [P] [FR-016] Revue FR-016 : aucun `token`/`baseUrl` dans les colonnes des 4 tables.
- [x] **T033** [P] Documentation `v2/README.md` ou `docs/` : modèle site/intercom/porte, où vit chaque réglage.
- [x] **T034** Exécuter `quickstart.md` Q-01 à Q-13.
- [x] **T035** Mettre à jour `docs/registres/etat-reel.md` avec les preuves (typecheck, vitest, build, db:check chiffrés).

- [x] **T036** Test manuel chronométré du parcours complet (site → intercom → porte → association), consigné dans `docs/registres/etat-reel.md` : SC-001, cible < 5 minutes sans éditer de YAML (analyze C2).
- [x] **T037** Ajouter les identifiants FR aux descriptions de tâches pour la traçabilité (analyze C1) : T001→FR-001..005, T007→FR-015..018, T010/T019→FR-018, T024→FR-007..010, T026→FR-012/013.
- [x] **T038** Afficher `guard_profile` comme « indicatif » dans l'UI tant que RING T101 n'est pas fait (analyze C3), avec la chaîne i18n correspondante ×5.

## Phase 8 — Hors dépôt LCD (dépôt RING, à faire séparément)

Ces tâches ne sont pas exécutables ici et ne bloquent pas les phases 1 à 7 (le mapping de test vise un script factice).

- [x] **T100** [RING] Créer un service d'entrée paramétré `ring_intercom.ouvrir` (`porte`, `logement_id`, `actor`, `source`) qui appelle `script.unlock_front`.
- [x] **T101** [RING] Remplacer `door_key: "front"` par une clé dérivée du paramètre `porte` ; préfixer les entités de politique par site/porte.
- [x] **T102** [RING] Résoudre `<DOOR_BUTTON>`, `<RING_EVENT>`, `<BATTERY>`, `<SESSION>` par paramétrage (blueprint), sinon HA refuse de charger.
- [x] **T103** [RING] Émettre un webhook signé vers `/api/ha/evenements` à chaque tentative, y compris refus.
- [x] **T104** [RING] Trancher le `recorder` (`purge_keep_days: 10` actuel vs 30 jours) et vérifier que les entités d'ouverture ne sont pas exclues par `*code*`/`*keymaster*`.
- [x] **T105** [SysriX] Refuser une seconde session sur le même intercom (si l'exigence FR-006 doit être tenue côté HA).
- [x] **T106** [SysriX] Ajouter une libération de session quand l'onglet disparaît (`keep_alive_timeout=None`).
- [x] **T107** [Déploiement] HA derrière Caddy + Authelia en HTTPS — condition du micro (prérequis 005).
- [x] **T108** [Déploiement] Règles `tuer_action` de la carte SysriX : script gardé uniquement.

## Dépendances

```
T001 → T002 → T003 → T004
T003 → T005, T006 → T007 → T008
T007 + T009 → T010 → T011, T012
T007 → T013 → T014, T015, T016 → T017
T017 + T018 → T019 → T020, T021, T022, T023
T007 + T005 → T024 → T025 → T026 → T027, T028
T026 → T029 → T030
Toutes → T031…T035
```

## Parallélisation

- `[P]` sur T004, T005, T006, T008, T031, T032, T033.
- Ne pas paralléliser T013 et T018 : même route, même fichier.
- Les phases 3 à 6 sont séquentielles entre elles (chaque checkpoint est la précondition de la suivante).

## MVP

Phases 1 → 2 → 3 → 4 → 6 (T024–T028) : un site, un intercom, une porte, une ouverture auditée. La phase 5 ajoute les deux topologies, la phase 7 les preuves.