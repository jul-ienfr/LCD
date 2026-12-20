# Implementation Plan: i18n multilingue — staff et voyageur

**Branch**: `010-i18n-multilingue` | **Date**: 2026-12-06 | **Spec**: [spec.md](./spec.md)

**Input**: `specs/010-i18n-multilingue/spec.md`

## Summary

Remplacer les 61 fichiers de dictionnaires TS à cinq constantes par **un
catalogue par locale et par surface**, chargé à la demande, avec messages ICU
(pluriels,
formats) et RTL. Migrer à iso-contenu les 2 420 clés existantes, puis ajouter
les langues par vagues : `pt, pl, ru` (vague 1), `zh-CN, ja, ar` (vague 2),
`uk, ro` (vague 3), `hi, bn, id, ur` (vague 4, conditionnelle). **Les deux
surfaces passent à 18** : le staff expose les 18 locales dès la fin de P3,
avec repli par clé sur le français et mention « bêta » tant qu'une locale
n'est pas complète ; les traductions staff suivent les mêmes vagues que
l'invité.

## Technical Context

**Language/Version**: TypeScript 5.x, Svelte 5.59, SvelteKit 3.4.1, Node 24
**Primary Dependencies**: SvelteKit, Tailwind 4, Drizzle, Vitest, Playwright
**Storage**: PostgreSQL — **aucune migration** (les codes langues sont en `jsonb`)
**Testing**: Vitest (moteur, parité, formateur, pages), `svelte-check`, build,
Playwright (parcours), audit axe
**Target Platform**: serveur Node (adapter-node), navigateurs staff
**Project Type**: application web
**Performance Goals**: invité < 50 Ko gzip, staff < 200 Ko par chunk ; le
staff ne charge que la locale active
**Constraints**: HTML-first, `csr = false` côté public/voyageur, repli français
**Scale/Scope**: 88 pages staff, 22 pages publiques rendues serveur, 2 420 clés, 18 locales sur les deux surfaces (7 218 chaînes invité + 38 502 chaînes staff à terme)

## Constitution Check

- **Périmètre V2** : uniquement `v2/src`, `v2/scripts`, `v2/tests`, `specs/`.
- **Domaine pur** : le registre `src/domain/langue.ts` ne dépend d'aucun
  framework ; les catalogues vivent dans `src/lib/i18n`.
- **Sécurité tenant** : aucune requête modifiée ; la langue reste une
  préférence d'affichage validée.
- **Qualité** : tests de parité, de pluriels, de fuite de français, budget JS,
  audit a11y.
- **i18n** : clés typées, repli par clé, `lang`/`dir`, `Intl`.

Aucune violation.

## Architecture cible

```text
v2/src/domain/langue.ts                  # registre pur : code, nom natif, dir, Intl, vague
v2/src/lib/i18n/
├── catalogues/
│   ├── invite/
│   │   ├── fr.ts                        # source typée (401 clés)
│   │   ├── en.ts … ur.ts                # une locale = un fichier
│   ├── staff/
│   │   ├── fr.ts                        # source typée (2 139 clés)
│   │   ├── en.ts … ur.ts                # 18 locales, partielles autorisées
├── formater.ts                          # Intl : dates, nombres, euros, pluriels
├── message.ts                           # ICU réduit : {x}, {n, plural}, {n, number}
├── resoudre.ts                          # ?lang → cookie → Accept-Language → fr
├── charger.server.ts                    # imports dynamiques + cache (surface, locale)
├── index.ts                             # API typée : tInvite(), tStaff(section)
└── pseudo-locale.ts                     # en-XA, développement uniquement
```

### Registre unique

```ts
// src/domain/langue.ts
export const LOCALES = [
  { code: "fr", nom: "Français", dir: "ltr", intl: "fr-FR", vague: 0, surfaces: ["invite", "staff"] },
  { code: "pt", nom: "Português", dir: "ltr", intl: "pt-PT", vague: 1, surfaces: ["invite", "staff"] },
  { code: "ar", nom: "العربية", dir: "rtl", intl: "ar", vague: 2, surfaces: ["invite", "staff"] },
  // …
] as const;
```

`LANGUES`, `LANGUES_VOYAGEUR`, `LANGUES_PUBLIQUES`, `LANGUES_GUIDE` et les
listes de noms deviennent des projections de `LOCALES`. Une seule source.

### Catalogue et typage

```ts
// catalogues/invite/fr.ts
export const fr = {
  commun: { retourAccueil: "Retour à l'accueil", … },
  sejour: {
    nuits: "{n, plural, one {# nuit} other {# nuits}}",
    arrivee: "Arrivée",
  },
  // …
} as const;

export type CatalogueInvite = typeof fr;
```

```ts
// catalogues/invite/en.ts
import type { CatalogueInvite } from "./fr";
export const en: CatalogueInvite = { … };   // clé manquante = erreur de compilation
```

**Deux niveaux de complétude, volontairement différents :**

| Surface | Type | Règle |
|---|---|---|
| Invité / public | `CatalogueInvite` complet | Une locale publiée est complète ; `svelte-check` et la CI refusent une clé manquante ou vide |
| Staff | `CatalogueStaffPartiel = DeepPartial<CatalogueStaff>` | Une locale peut être partielle ; le repli par clé affiche le français, la couverture est calculée pour le badge « bêta » |

Le français reste le contrat des deux surfaces. Côté staff, la complétude est
un objectif de qualité suivi par `i18n:etat`, pas un prérequis de compilation :
c'est ce qui permet d'exposer les 18 langues dès la fin de P3.

### Messages = données, plus de fonctions

Aujourd'hui 205 clés sont des fonctions (`(n) => \`${n} jour(s)\``). Elles ne
peuvent pas traverser la sérialisation SvelteKit (`+page.server.ts` →
`+page.svelte`) et sont fausses au pluriel. Elles deviennent des messages ICU :

| Avant | Après |
|---|---|
| `jours: (n) => \`${n} jour(s)\`` | `jours: "{n, plural, one {# jour} other {# jours}}"` |
| `t.jours(3)` | `tf(t.jours, { n: 3 })` |
| `scoreSur: (n) => \`${n}/100\`` | `scoreSur: "{n}/100"` |

`tf` (traduire-formater) utilise `Intl.PluralRules` native : aucun paquet
runtime, pluriels corrects pour `pl` (one/few/many), `ru`, `uk`, `ar`
(zero/one/two/few/many/other).

Les valeurs déjà formatées (date, montant) sont passées en chaîne :
`tf(t.expireLe, { date: formaterDate(d, locale) })`.

### Chargement

**Invité / public** — rendu serveur (`csr = false`), aucune donnée au client :

```ts
// +page.server.ts
const t = await tInvite(langueRequetePublique(event));
return { t };
```

`charger.server.ts` importe dynamiquement `catalogues/invite/<locale>` et met
en cache par locale. Le navigateur ne reçoit que le HTML rendu.

**Staff** — pages interactives ; le serveur résout la section et la sérialise :

```ts
// src/routes/hote/planning/+page.server.ts
const t = await tStaff(langueRequete(event), "planning");
return { t };
```

```svelte
<!-- +page.svelte -->
<script lang="ts">
  let { data } = $props();
  const t = $derived(data.t);
</script>
<h1>{t.titre(data.moisLabel)}</h1>
```

Conséquences : plus aucun `import { traductionsPlanning }` dans les `.svelte` ;
le chunk client ne contient plus aucune langue ; `masquerFonctions` disparaît.

### Résolution de langue

Ordre : `?lang=` valide → cookie `lcd_langue` → `Accept-Language` → `fr`.

- Correspondance BCP-47 : `pt-BR` → `pt`, `en-GB` → `en`, `zh-TW` → `zh-CN`.
- `Vary: Accept-Language, Cookie` sur les réponses publiques (cache HTTP).
- `langueRequeteDocument` reste : un écran staff ne s'annonce pas en `ar`.

### Formats

`formater.ts` expose `formaterDate`, `formaterDateHeure`, `formaterNombre`,
`formaterEuros`, `formaterPourcentage`, tous basés sur `Intl` et la locale
`intl` du registre. Les 60 `"fr-FR"` en dur sont remplacés. Les montants
restent en euros (décision D9 hors périmètre : devises multiples).

### RTL

- `hooks.server.ts` écrit `dir` sur `<html>` à partir du registre.
- 235 utilitaires physiques dans 40 fichiers → équivalents logiques Tailwind 4 :
  `ml-`→`ms-`, `mr-`→`me-`, `pl-`→`ps-`, `pr-`→`pe-`, `left-`→`start-`,
  `right-`→`end-`, `text-left`→`text-start`, `text-right`→`text-end`,
  `border-l`→`border-s`, `border-r`→`border-e`.
- Captures avant/après sur les écrans critiques, audit axe.

### E-mails et SMS

`email-reservation.ts`, `envoyer-facture.ts`, `envoyer-releve.ts`,
`magic-link.ts` reçoivent la langue du destinataire (cookie ou `langue` du
voyageur) et rendent depuis `catalogues/invite/<locale>` section `emails`.
Sujets et corps localisés ; les montants passent par `formaterEuros`.

### SEO

- Helper `alternates(url, locales)` : `canonical` + un `link rel="alternate"
  hreflang` par locale + `x-default`.
- Appliqué à `/`, `/aide`, `/reserver`, `/tarifs`, `/legales`, `/retour`,
  `/site/[slug]`, `/voyageur` (noindex si lien personnel).
- Sitemap : une entrée par page publiée et par langue servie.

## Migration des 2 420 clés

1. **Script unique** `scripts/i18n-migrer.mts` (TypeScript compiler API) :
   lit les 61 fichiers, extrait les 5 constantes, écrit
   `catalogues/<surface>/<locale>.ts` en conservant l'ordre et les sections.
2. **Conversion des 205 fonctions** en messages ICU, écran par écran, avec un
   tableau de correspondance relu (pas de génération aveugle).
3. **Bascule des écrans** par lots, avec snapshots HTML avant/après :
   - lot 1 : invité/public (vitrine, aide, réservation, retour, maintenance) ;
   - lot 2 : voyageur (séjour, guide, incidents, départ, avis, préférences) ;
   - lot 3 : staff exploitation (planning, logements, ménage, missions) ;
   - lot 4 : staff finance (factures, compta, dépenses, prix, cautions) ;
   - lot 5 : staff administration (utilisateurs, accès, sécurité, audit, entités) ;
   - lot 6 : staff reste (relation, conformité, intégrations, tourisme, etc.).
4. **Suppression** des anciens modules et de `masquerFonctions` quand le lot 6
   est vert. Aucun fichier de route ne référence plus un dictionnaire.

## Phases

| Phase | Contenu | Livrable | Estimation |
|---|---|---|---|
| **P0 — Cadrage** | Valider D1-D8, mesurer l'usage réel (`lcd_langue`, `?lang=`, `Accept-Language`, `fiches_police.nationalite`), figer les vagues | Décisions signées, tableau de bord de départ | 1-2 j |
| **P1 — Socle moteur** | `domain/langue.ts`, `resoudre.ts`, `message.ts`, `formater.ts`, `charger.server.ts`, tests unitaires | Moteur testé, non branché | 6-8 j |
| **P2 — Migration invité** | Catalogues invité 6 langues, bascule des 22 pages publiques rendues serveur + voyageur, emails en lecture | Invité 100 % catalogue, 0 régression | 5-6 j |
| **P3 — Migration staff** | Catalogues staff 5 langues complètes, bascule des 88 pages, sélecteur ouvert aux 18 locales (repli + badge), suppression de `masquerFonctions` | Staff 100 % catalogue, chunk mono-langue, 18 locales sélectionnables | 8-10 j |
| **P4 — Pluriels, formats, RTL** | ICU sur les 205 messages, 60 `fr-FR`, 235 utilitaires logiques, `dir` | Pluriels corrects, RTL prêt | 5-7 j |
| **P5 — Résolution et SEO** | `Accept-Language`, BCP-47, `Vary`, `alternates`, sitemap | Première visite localisée, SEO complet | 3-4 j |
| **P6 — Vague 1** | `pt`, `pl`, `ru` : invité (401 clés) + staff (2 139 clés), relecture, recette, captures | 9 langues sur les 2 surfaces | 8-10 j |
| **P7 — Vague 2** | `zh-CN`, `ja`, `ar` : invité + staff, polices, RTL arabe (staff inclus), recette | 12 langues sur les 2 surfaces | 10-13 j |
| **P8 — Vague 3** | `uk`, `ro` : invité + staff, relecture, recette | 14 langues sur les 2 surfaces | 6-8 j |
| **P9 — Vague 4 (conditionnelle)** | `hi`, `bn`, `id`, `ur` : invité + staff, uniquement si les données le justifient | 18 langues sur les 2 surfaces | 10-12 j |
| **P10 — Transactionnel et contenu** | E-mails/SMS localisés, guide/site/annonce dans les nouvelles langues | Parcours voyageur de bout en bout | 4-6 j |
| **P11 — QA et gouvernance** | Pseudo-locale, tests de fuite, `i18n:etat`, export/import, runbook | CI bloquante, doc d'exploitation | 3-5 j |

**Ordre de grandeur total** : 80-100 jours à temps plein, dont ~25-30 j de
socle et migration, ~40-50 j de traduction (38 502 chaînes staff + 7 218
invité), ~10-15 j de QA/contenu. Les estimations sont indicatives et à
re-découper après P0.

**Option d'accélération staff** : traduire d'abord les 20 écrans quotidiens
(planning, logements, ménage, missions, factures, compta, demandes, messages),
soit ~1 200 clés par locale, et laisser le reste en repli français. Le staff
devient utilisable dans les 18 langues en ~2 j par locale au lieu de ~5, et la
couverture progresse ensuite sans bloquer. Le badge indique le pourcentage.

## Quality gates

- `npm run check` : locales invité complètes (typage) ; locales staff
  partielles autorisées (`DeepPartial`) avec repli par clé.
- `npm test` : parité clé par clé, pluriels 1/2/5/21, repli, fuite de français,
  formateur, résolution BCP-47.
- `npm run build` + `tests/budget-js.test.ts` : aucun chunk > 200 Ko gzip.
- `npm run audit:a11y` sur chaque vague, `lang`/`dir` vérifiés.
- Captures Playwright des écrans critiques en `de`, `pl`, `ar`, `zh-CN`.
- `npm run i18n:etat` : 0 clé manquante pour une locale invité publiée ;
  couverture affichée pour chaque locale staff (badge « bêta » sous 100 %).

## Risques et parades

| Risque | Parade |
|---|---|
| Migration massive casse un écran | Lots de 8-12 écrans, snapshots avant/après, revue visuelle |
| ICU réduit insuffisant | Tests des 4 familles ; cas complexes préformatés côté appelant |
| RTL casse la mise en page | Pseudo-locale, captures, migration CSS logique outillée |
| Traduction de mauvaise qualité | Glossaire, relecture native, captures contextuelles, ton par surface |
| Coût des vagues 3-4 | Porte de décision par les données, pas par le classement mondial |
| Volume staff : 38 502 chaînes | Repli par clé + badge, priorité aux 20 écrans quotidiens, mémoire de traduction |
| Interface staff partielle | Jamais de clé brute ; couverture visible ; ordre de traduction par usage réel |
| Régression performance | Mesure `measure:js` avant/après chaque lot staff |

## Hors périmètre

- Sous-chemins `/en/…` et domaines par langue.
- Devises multiples et fiscalité localisée.
- Traduction automatique en production.
- Langues régionales.
- Traduction staff complète avant activation : repli et badge assument une
  couverture partielle au démarrage.
