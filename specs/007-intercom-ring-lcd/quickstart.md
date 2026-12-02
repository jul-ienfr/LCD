# Quickstart — Intercom Ring et portes

**Feature**: `007-intercom-ring-lcd` | **Date**: 2026-12-01

Vérifications exécutables. **Q** = avant déploiement, **U** = après. Aucune ne demande une box réelle : le port `RuntimeBox` est substitué par un factice.

## Préconditions

| # | Précondition | Comment vérifier |
|---|---|---|
| P1 | `v2/` démarre et `npm run db:check` passe | `npm run db:check` |
| P2 | Migration `0122` appliquée | `npm run db:migrate` puis `\dt` sur les 4 tables |
| P3 | RLS active sur les 4 tables | `SELECT relname, relrowsecurity FROM pg_class WHERE relname IN (...)` → `true` ×4 |
| P4 | Un tenant de test avec 2 logements | `db:seed` ou fixture de test |
| P5 | `RuntimeBox` remplaçable par un factice dans les tests | `grep -r "creerRuntimeBox" tests/` |

## Q — avant déploiement

| # | Contrôle | Attendu |
|---|---|---|
| Q-01 | `npm run check` | 0 erreur |
| Q-02 | `npx vitest run tests/domain/portes tests/application/ouvrir-porte.test.ts` | vert |
| Q-03 | `npx vitest run tests/infrastructure/portes-repository.test.ts` | vert, dont le test d'isolation tenant |
| Q-04 | `npm run build` | OK |
| Q-05 | `grep -rn "entity_id" v2/src/domain/portes v2/src/application/services` | 0 résultat (SC-004) |
| Q-06 | `grep -rn "token\|baseUrl" v2/src/infrastructure/db/schema.ts` sur les 4 tables | aucun champ secret (FR-016) |
| Q-07 | Test : 2 tenants, `box_id` de A utilisé par B | `403`, aucune ligne `audit_logs` pour B (SC-006) |
| Q-08 | Test : porte `hall` associée à `log1` + `log2`, lecture pour `log1` | exactement 1 porte (SC-002) |
| Q-09 | Test : ajout d'un 3ᵉ logement à `hall` | aucune modification de code, 1 insertion (SC-007) |
| Q-10 | Test : même schéma, topologie « Ring par logement » | 1 porte par logement, zéro branche conditionnelle (SC-005) |
| Q-11 | Test : 20 demandes couvrant les 6 motifs | 20 lignes `audit_logs` (SC-003) |
| Q-12 | Test : échec réseau sur `executer` | une seule tentative, `outcome: failed` (FR-011) |
| Q-13 | Aucune chaîne en dur dans `+page.svelte` | `npm run test:i18n` ou revue (C3) |
| Q-14 | Aucun fichier de `homeassistant/` modifié pour déclarer un site | `git status homeassistant/` vide (SC-001) |
| Q-15 | Parcours complet chronométré | < 5 min, sans YAML (SC-001, T036) |

## U — après déploiement

| # | Contrôle | Attendu |
|---|---|---|
| U-01 | Ouvrir `/hote/portes` avec un compte hôte | l'inventaire s'affiche, box en ligne ou non, sans erreur 500 |
| U-02 | Associer la porte de hall à 2 logements | les 2 dashboards la listent |
| U-03 | Se connecter en hôte du 3ᵉ logement non associé | la porte n'apparaît pas |
| U-04 | Appeler `/api/portes/ouvrir` pour ce 3ᵉ logement | `refused / non_autorise`, aucune requête vers la box |
| U-05 | Ouvrir depuis le logement autorisé | `performed`, ligne dans `audit_logs` avec `cible` et `ref` |
| U-06 | Redemander dans les 30 s | `refused / cooldown_active` |
| U-07 | Couper la box (URL invalide) et redemander | `failed / box_injoignable`, aucun nouvel essai |
| U-08 | Envoyer un webhook avec une signature fausse | `401`, aucune écriture |
| U-09 | Envoyer un webhook valide | `202`, une ligne avec `qui: "ha"` |
| U-10 | Vérifier `audit_logs` | aucun jeton, aucune URL complète, aucun `entity_id` |

## Ce qui n'est pas vérifiable ici

- La présence réelle de `script.unlock_front` et son comportement : dépend du dépôt RING et d'une box en marche. Voir `tasks.md` phase 6.
- Le talk et la vidéo : hors périmètre, dépend de `SysriX/ring_intercom_talk_ha_integration`.
- La disponibilité du snapshot : impossible sur HA ≥ 2026.10 (R14 de RING).