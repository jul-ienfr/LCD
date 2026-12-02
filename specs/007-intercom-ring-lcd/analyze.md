# Analyse de cohérence — feature 007

**Feature**: `007-intercom-ring-lcd` | **Date**: 2026-12-01 | **Verdict**: **GO avec 3 corrections**

Analyse croisée `spec.md` → `plan.md` → `data-model.md` → `contracts/` → `tasks.md`. Chaque constat est vérifié par grep ou lecture, pas par impression.

---

## 1. Couverture des exigences par les tâches

**Constat** : 13 des 18 exigences ne sont citées dans aucune tâche. Ce n'est pas 13 exigences non couvertes — le travail est là — mais 13 exigences non **traçables**, ce qui revient au même en revue.

| FR | Couverte par | Traçabilité |
|---|---|---|
| FR-001 site + box HTTPS | T001 (CHECK), T009, T010 | **A_MARQUER** |
| FR-002 intercom `device_api_id` | T001 (unique), T003, T013 | **A_MARQUER** |
| FR-003 portes par intercom | T001, T013, T014 | **A_MARQUER** |
| FR-004 association N..N | T001, T018 | **A_MARQUER** |
| FR-005 doublon `device_api_id` | T001, T015 | OK |
| FR-006 portes exactes du logement | T007, T008, T020 | OK |
| FR-007 adressage par UUID | T024, T025 | **A_MARQUER** |
| FR-008 refus avant réseau | T005, T024 | **A_MARQUER** |
| FR-009 objet logique `logX_ouvrir_<porte>` | T024 | **A_MARQUER** |
| FR-010 six motifs distincts | T005, T024, T027 | **A_MARQUER** |
| FR-011 pas de réémission | T028 | OK |
| FR-012 une ligne d'audit par demande | T026, T027 | **A_MARQUER** |
| FR-013 audit 30 jours + tenant | T002, T026 | **A_MARQUER** |
| FR-014 webhook entrant signé | T029, T030 | OK |
| FR-015 contrôle tenant avant box | T007, T008 | **A_MARQUER** |
| FR-016 aucun jeton exposé | T006, T032 | OK |
| FR-017 table d'abord, env en repli | T009 | OK |
| FR-018 inventaire filtrable | T010, T019 | **A_MARQUER** |

**Correction C1** : ajouter les identifiants FR dans les descriptions de tâches (T001→FR-001..005, T024→FR-007..010, T026→FR-012/013, T007→FR-015..018). Une heure de travail, aucune ligne de code.

## 2. Couverture des critères de succès

Six des sept SC sont testés (SC-002..SC-007). **SC-001** — « un hôte enregistre un site, un intercom et une porte en moins de 5 minutes, sans éditer de YAML » — n'a **aucune** tâche ni contrôle. Or c'est le critère qui décide si le produit est utilisable par toi ou seulement par un développeur.

**Correction C2** : ajouter `T036` — test manuel chronométré du parcours complet, consigné dans `etat-reel.md`. Et `Q-14` dans `quickstart.md` : vérifier qu'aucun fichier de `homeassistant/` n'a besoin d'être édité pour déclarer un site.

## 3. Incohérence trouvée : le garde-fou ne peut pas être distinct par porte

`data-model.md` §2 donne `portes.guard_profile ∈ {standard, strict, libre}`, et `spec.md` US6 scénario 1 attend qu'une porte Shelly ait « un `guard_profile` différent ». Mais `research.md` **R8** constate que les entités de politique RING sont globales (`input_boolean.auto_unlock_enabled`, `input_number.unlock_cooldown_seconds`, `input_datetime.auto_unlock_window_*`), non préfixées par porte.

**Conséquence** : aujourd'hui `guard_profile` est une **étiquette décorative**. Deux portes avec des profils différents partagent le même cooldown, parce que la valeur n'existe qu'une fois côté HA.

**Correction C3** : deux options, à trancher avant la phase 6.

| Option | Effet | Coût |
|---|---|---|
| **A** — garder `guard_profile` mais le déclarer **indicatif** dans la spec, et préfixer les entités de politique par porte côté RING (T101, déjà listé) | honnête, aucune duplication | dépend du dépôt RING |
| **B** — supprimer `guard_profile` du schéma | plus simple, mais perd la trace de l'intention | retire une colonne, US6 scénario 1 à réécrire |

Recommandation : **A**. `guard_profile` documente l'intention et devient effectif dès que T101 est fait. Le déclarer « indicatif » maintenant évite de promettre un comportement que le code ne tient pas.

## 4. Points non résolus assumés

| # | Point | Traitement |
|---|---|---|
| R1 | stabilité de `device_api_id` après re-pairing Ring | **Non résolu.** Plan B documenté : `compte_ring_ref` + réassociation manuelle. À vérifier sur box réelle. |
| R8 | garde-fou non paramétré par porte | Voir C3 ci-dessus |
| R9 | carte SysriX peut contourner le garde-fou | Règle de déploiement (T108) ; aucune garantie logicielle |
| — | aucun test d'exécution : pas de box HA dans la pile LCD | Assumé : le port `RuntimeBox` est substitué par un factice dans tous les tests |

## 5. Contradictions vérifiées

| # | Vérification | Résultat |
|---|---|---|
| 1 | La spec promet-elle un `entity_id` quelque part ? | Non. `grep entity_id spec.md` : 0. |
| 2 | Les contrats exposent-ils un jeton ? | Non. `jetonRef` / `compteRingRef` sont des références vault. |
| 3 | Les tâches contredisent-elles le plan sur la structure ? | Non. T001–T007 suivent `plan.md` §Structure à l'identique. |
| 4 | Le vocabulaire des motifs est-il identique dans spec, data-model et contrat ? | Oui, 6 valeurs, même liste. |
| 5 | `portes.intercom_id` nullable est-il cohérent avec US6 ? | Oui, et avec `CHECK (intercom_id IS NOT NULL OR script_cible IS NOT NULL)`. |
| 6 | Le plan de retrait est-il réel ? | Oui : additive, migration inverse, `BOX_RUNTIME_CONFIG` conservé en repli. |
| 7 | SC-004 « aucun entity_id » est-il testé ? | Oui, Q-05 et T031, par grep. |

## 6. Verdict

**GO**, avec C1 (traçabilité FR), C2 (SC-001) et C3 (statut de `guard_profile`) traités avant d'attaquer la phase 3.

Le plan est exécutable : le MVP (phases 1 → 2 → 3 → 4 → 6) ne dépend d'aucun dépôt externe, le port `RuntimeBox` est déjà écrit et testé, et la migration est purement additive donc réversible.
