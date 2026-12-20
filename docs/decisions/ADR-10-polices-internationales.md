# ADR-10 — Polices pour l'arabe, le chinois et le japonais

```text
Statut : ACCEPTÉ
Date : 2026-12-19
Décideur : produit / technique
Source : spec 010, T094
```

## Contexte

Les 18 locales publiées incluent l'arabe (`ar`, RTL), l'ourdou (`ur`, RTL),
le chinois simplifié (`zh-CN`), le japonais (`ja`), l'hindi (`hi`) et le
bengali (`bn`). Les polices web auto-hébergées Inter Variable et Fraunces
couvrent le latin et le cyrillique, pas les idéogrammes CJK ni les écritures
arabes ou indiennes. Charger des sous-ensembles webfont pour ces écritures
coûterait plusieurs mégaoctets de téléchargement et retarderait ou bloquerait
le premier rendu sur mobile.

Le guide voyageur PDF, lui, utilise `pdf-lib`, qui n'embarque que les polices
standard WinAnsi et ne sait pas façonner les écritures complexes (liaisons
arabes, conjoints devanagari/bengali).

## Décision

1. **Web — pile système, aucun téléchargement dédié pour `ar`/`zh`/`ja`**
   (ni `hi`/`bn`/`ur`). La pile des thèmes est
   `"Inter Variable", "Inter repli", ui-sans-serif, system-ui, -apple-system,
   "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif`
   (`v2/src/domain/apparence/registre.ts:3-4`) : le navigateur choisit la
   police système installée qui couvre chaque écriture.
2. **Noms natifs du sélecteur hors police web** : `v2/src/app.css:1173-1179`
   force `system-ui, -apple-system, "Segoe UI", Roboto, "Noto Sans", sans-serif`
   sur `[data-selecteur-langue] .sr-only`, ce qui évite de télécharger les
   sous-ensembles cyrilliques et latin-ext d'Inter pour ces noms.
3. **Polices latines auto-hébergées** : `@fontsource-variable/inter` et
   `@fontsource-variable/fraunces` sont importées dans
   `v2/src/routes/+layout.svelte:2-3` ; `Inter Variable` est chargée avec
   `font-display: swap` et la police de repli « Inter repli » reprend les
   métriques d'Inter (`size-adjust`, overrides d'ascendante/descendante,
   `v2/src/app.css:1-27`) pour éviter tout décalage au basculement.
4. **PDF du guide — Noto embarqué en sous-ensemble** :
   `embarquerPolicePdf` (`v2/src/lib/server/polices-pdf.ts:56-69`) embarque
   `NotoSans-Regular.ttf` (cyrillique et autres écritures rendues) ou
   `NotoSansCJKsc-Regular.otf` pour `zh-CN` et `ja`, avec `{ subset: true }`
   et cache mémoire. Les écritures non rendues par `pdf-lib` (`ar`, `ur`,
   `hi`, `bn`) lèvent `PolicePdfIndisponible` puis un message explicite côté
   route (`v2/src/routes/hote/logements/[id]/guide/pdf/+server.ts`) ; le
   guide web reste disponible dans ces langues.

## Conséquences

- Aucune requête de police bloquante pour `ar`, `zh-CN`, `ja` : le rendu
  dépend des polices système de l'appareil, avec une typographie qui peut
  varier selon l'OS, sans impact sur les budgets JS ni sur le temps de rendu.
- Captures du 19/12 : 12 locales des vagues (dont `ar`, `zh-CN`, `ja`, `hi`,
  `bn`, `ur`) × 13 écrans × 2 viewports = 312 captures, 0 anomalie,
  0 débordement ; captures T065 `fr`/`de`/`en-XA` (78) 0 débordement ;
  audits axe 0 violation. Preuves :
  `v2/.artifacts/ergonomie-vagues-20261219/rapport-vagues.json`,
  `v2/.artifacts/verif-recette-vagues-20261219.json`,
  `v2/.artifacts/ergonomie-t065-20261219/rapport-final.json`.
- PDF : `zh-CN` et `ja` sont couverts par Noto CJK ; `ar`, `ur`, `hi`, `bn`
  restent explicitement refusés en PDF (pas de façonnage complexe), sans
  bloquer le guide web.
- Budget JS inchangé : 201 fichiers client, 1 683,3 Ko ; médiane staff
  72,3 Ko gzip (voir `docs/baseline-i18n-2026-12-19.md`).
