# Diagnostic Archify 2026-12-11 — v2/src (référence de départ 011)

```text
Commande : node .claude/skills/archify/bin/archify.mjs code-analysis check v2/src --language ts --fail-on never --out .archify/code-analysis-src-20261211 --json
Résultat : verdict "attention" — 1257 fichiers analysés, 237 constats (1 error, 72 warning, 164 info)
Sortie complète : .archify/code-analysis-src-20261211/ (overview.json, findings.json, module-graph)
```

## Constats qui fondent la spec 011

| Constat | ID Archify | Sévérité | Signification | Traitement 011 |
|---|---|---|---|---|
| Cycle de modules `domain` <-> `domain/apparence` (`domain/identite-site.ts:1`, `domain/apparence/types.ts:1`) | COUP-c8d0ec111bc1 | error | Les deux modules se dépendent mutuellement au niveau package | T032 : noyau de types partagés sans dépendance retour |
| `load` de `routes/hote/rapports/+page.server.ts` — complexité 287, 2337 lignes | COMP-7340f8590a93 | warning | Fonction géante, difficile à tester et à corriger | T030 : découpage en agrégations SQL bornées, seuil 25 |
| `SynchroniserFournisseur.executer` — complexité 112, 695 lignes | COMP-59322a0e779d | warning | Orchestration fournisseur monolithique | T031 : découpage par fournisseur et par événement |
| Cycle d'imports différé `lib/server/fournisseur-outbox.ts` <-> `lib/server/outbox-jobs.ts` | COUP-6afc82cc4668 | warning | Dépendance circulaire entre les deux fichiers d'outbox | T033 : inversion ou extraction du branchement |
| Catalogues i18n : 48 fichiers, ~78 443 lignes, fichiers staff > 3500 lignes par langue | COUP-122a9e2a32cc et consorts (20 en concentration) | warning/info | Concentration de volume, relecture pénible | T034 : découpage par domaine, chargement à la langue |
| `application/ports` sans fichier d'entrée, 242 imports directs depuis les cas d'usage | COUP-f3c6eae8a57d | info | Fuites internes tolérées, style d'imports profonds assumé | Aucun chantier : signal seulement, pas de refactor isolé |

## Distribution des constats

- `complexity/function` : 213 (dont les deux fonctions ci-dessus en tête)
- `coupling/concentration` : 20 (presque tous dans `lib/i18n`)
- `coupling/import-cycle` : 1
- `coupling/internal-leak` : 2 (info)
- `coupling/cycle` : 1 (error)

## Limites de cette mesure

- Analyse statique des imports TS uniquement : elle ne prouve ni les cycles runtime, ni les défauts fonctionnels.
- Le périmètre `v2/src` inclut le legs `src/app` (Next.js, référence de parité hors build) : les constats y sont moins prioritaires.
- Première passe sur tout `v2/` refusée par Archify (artefacts Playwright modifiés pendant l'extraction) : le diagnostic porte donc sur `v2/src`.

## Décision associée (2026-12-11)

Facturation électronique : **module intégré au SaaS LCD, sans plateforme agréée externe**. La spec 011 (FR-013, T043-T045) formalise les formats structurés, la réception/import, les statuts et la piste d'audit dans le produit lui-même.
