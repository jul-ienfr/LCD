# Checklist qualité — Plan

**Feature**: `007-intercom-ring-lcd` | **Date**: 2026-12-01

Contrôle de la **faisabilité et de la cohérence du plan**, pas de la spec.

## Architecture

- [ ] CHK101 — Le domaine `src/domain/portes/` n'importe ni Drizzle ni HTTP ? Condition C1 du plan, vérifiable par grep
- [ ] CHK102 — `src/application/services/ouvrir-porte.ts` reçoit `RuntimeBox` par injection, pas par import ? C1
- [ ] CHK103 — Aucun import `@/infrastructure` dans `src/application/` ? C1, `npm run check` le détecte si la règle ESLint existe
- [ ] CHK104 — Les 4 tables portent `tenant_id` + politique RLS ? C2, T002
- [ ] CHK105 — La vérification `(logement, porte)` est dans la requête de résolution, pas après ? C2, `data-model.md` §4
- [ ] CHK106 — L'adapter `runtime-box-http.ts` reste inchangé ? plan §Structure le dit ; vérifier qu'aucune tâche ne le modifie
- [ ] CHK107 — Le port `RuntimeBox` existant suffit-il, ou faut-il l'étendre ? Il expose `etat` et `executer` — suffisant pour US1 et US4

## Migration et réversibilité

- [ ] CHK108 — La migration `0122` est purement additive ? 4 CREATE + 1 ADD COLUMN nullable
- [ ] CHK109 — Un plan de retrait existe et est exécutable ? plan §Complexity Tracking
- [ ] CHK110 — `BOX_RUNTIME_CONFIG` reste fonctionnel après migration ? FR-017, T009, aucune suppression
- [ ] CHK111 — La migration inverse est décrite (DROP des 4 tables + DROP COLUMN) ? à écrire dans le fichier, pas seulement dans le plan
- [ ] CHK112 — Les index sont-ils posés sur les colonnes réellement filtrées ? `(logement_id)` sur `portes_logements`, `(tenant_id, box_id)` sur `sites`

## Sécurité

- [ ] CHK113 — Aucun secret dans une colonne : `jeton_ref` et `compte_ring_ref` sont des références ? T001, T032
- [ ] CHK114 — Le webhook entrant vérifie la signature **avant** toute lecture en base ? contrat `portes-api` §POST `/api/ha/evenements`
- [ ] CHK115 — La comparaison de signature est en temps constant ? modèle `api/box/heartbeat`, T029
- [ ] CHK116 — L'horodatage du webhook est borné (rejeu) ? 300 s, contrat
- [ ] CHK117 — Aucun `entity_id` ne remonte en réponse d'API ? SC-004, Q-05, T031
- [ ] CHK118 — Un `box_id` d'un autre tenant est inatteignable même deviné ? C2, Q-07

## Performance et robustesse

- [ ] CHK119 — La résolution tient en une requête ? `data-model.md` §4, oui
- [ ] CHK120 — Le comportement sur échec réseau est-il « pas de réémission » ? FR-011, T028 ; vérifier que `fetchAvecReessais` n'est **pas** utilisé pour `executer`
- [ ] CHK121 — Une box lente bloque-t-elle l'UI ? timeout du port à vérifier dans `runtime-box-http.ts`
- [ ] CHK122 — Le nombre d'ouvertures par jour justifie-t-il un cache ? Non — quelques dizaines, pas de cache

## Traçabilité et tâches

- [ ] CHK123 — Chaque phase a un checkpoint vérifiable ? 7 checkpoints dans `tasks.md`
- [ ] CHK124 — Les dépendances entre tâches sont-elles acycliques ? graphe `tasks.md` §Dépendances
- [ ] CHK125 — Le MVP est-il réalisable sans les phases 5, 7 et 8 ? oui, phases 1-2-3-4-6
- [ ] CHK126 — Les 9 tâches hors dépôt sont-elles bien séparées et non bloquantes ? phase 8, le mapping de test vise un script factice
- [ ] CHK127 — Chaque FR est rattachée à au moins une tâche ? **NON — 13 FR non citées.** Voir `analyze.md` C1

## Preuves

- [ ] CHK128 — Les 4 commandes obligatoires de la constitution IV sont dans `quickstart.md` ? Q-01 à Q-04
- [ ] CHK129 — Le registre `etat-reel.md` est prévu en mise à jour ? T035
- [ ] CHK130 — La documentation utilisateur est prévue ? T033

**Total** : 30 contrôles. **1 en échec** (CHK127) — traité par `analyze.md` C1.
