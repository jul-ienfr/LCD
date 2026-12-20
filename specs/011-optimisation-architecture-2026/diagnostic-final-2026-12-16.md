# Diagnostic Archify final — 2026-12-16 (T064)

**Statut : vert sur la baseline versionnée.** Aucun constat de cycle, aucune erreur, tous les constats restants sont acceptés dans `.archify/code-analysis-baseline.json`.

## Commande exécutée (identique au job CI `archify`)

```bash
node .claude/skills/archify/bin/archify.mjs code-analysis check v2/src \
  --language ts \
  --baseline .archify/code-analysis-baseline.json \
  --fail-on warning --new-only \
  --out .archify/code-analysis-ci --json
```

- **Exit 0**, `status: ok`, verdict `none-found`, `failing: []`.
- 1 371 fichiers TypeScript analysés.
- **229 constats, 100 % acceptés** : `accepted: 229`, `changed: 0`, `stale: 0`, `new: 0`.
- Répartition : **224 complexité**, **2 concentration**, **3 fuite interne**, **0 cycle** (ni `coupling/cycle`, ni `coupling/import-cycle`).
- Sévérités : 0 erreur, 50 avertissements, 179 informations — toutes couvertes par la baseline avec justification datée.

## Comparaison avec le diagnostic de départ (2026-12-11)

| | 2026-12-11 | 2026-12-16 |
|---|---|---|
| Constats | 237 | 229 |
| Erreurs | 1 | **0** |
| Cycles | 1 erreur de cycle | **0** |
| Avertissements | 72 | 50 |
| Informations | 164 | 179 |
| Acceptés en baseline | aucune baseline | 229 / 229 |
| Gate CI | non branché | **exit 0, 0 nouveau, 0 changé** |

Le seul constat de sévérité `error` du diagnostic initial (cycle d'imports) a disparu ; les 229 constats restants sont de la dette connue et acceptée (complexité existante, concentration de `schema.ts`, absence de point d'entrée `application/ports`), chacun avec une raison de baseline datée.

## Mise à jour de la baseline du 2026-12-16

Quatre preuves avaient évolué après la passe de couverture et la simplification de branches mortes :

| Constat | Avant | Après |
|---|---|---|
| `SynchroniserFournisseur.executer` | complexité 18 | **17** |
| `sousBlocFichesStocks` | complexité 16 | **15** |
| `domain/rapports-calculs.ts` | 1 919 lignes | **1 921** (2 commentaires) |
| `application/ports` (fuite interne) | preuve 89/111 fichiers, 262 imports | **rafraîchie** |

Baseline mise à jour avec `--update-baseline` : 229 entrées, **0 ajout, 0 retrait** (preuves rafraîchies, aucune dette nouvelle). Commande CI rejouée après mise à jour : exit 0, 229 acceptés / 0 changé.

## Artefacts

- `.archify/code-analysis-ci/{findings,overview,review,module-graph,raw-facts}.json` — rapport courant.
- `.archify/code-analysis-baseline.json` — baseline versionnée (229 constats, 0 cycle).
- `.artifacts/archify-ci-20261216b.json` — sortie JSON de la commande de vérification.
- `.archify/t051-green-final.json`, `.archify/t052-red3.json`, `.archify/t052-green2.json` — preuves T051/T052 (vert, rouge volontaire, retour au vert).

## Limites

- La dette acceptée reste de la dette : 224 constats de complexité (> 15) subsistent, dont les fonctions historiques du `load` rapports et de la synchronisation fournisseur ; les seuils Archify ne sont pas des seuils bloquants au-delà de la baseline (`--fail-on warning --new-only`).
- Le diagnostic porte sur `v2/src` (TypeScript), pas sur `v2/e2e` ni sur les scripts.
- À rejouer avant tout tag de clôture de 011 si de nouvelles modifications de `v2/src` arrivent après cette date.