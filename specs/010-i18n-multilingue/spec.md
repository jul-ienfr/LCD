# Feature Specification: i18n multilingue — staff et voyageur

```text
Statut : BROUILLON
Propriétaire : produit
Dernière vérification : 2026-12-06
Remplace / remplacé par : prolonge 001-i18n-staff
Source de vérité : specs/010-i18n-multilingue/tasks.md
```

**Feature Branch**: `010-i18n-multilingue`

**Created**: 2026-12-06

**Status**: Draft — décisions D1 à D8 à valider avant la phase 1

**Input**: « Prévois d'ajouter toutes ces langues les plus utilisées et de
modifier l'i18n dans un plan, aussi bien pour le staff que pour le voyageur. »

## Contexte mesuré (2026-12-06, branche `v2`)

| Élément | Valeur |
|---|---|
| Langues staff | 5 aujourd'hui (`fr, en, es, it, de`), cible 18 comme l'invité |
| Langues publiques / voyageur | 6 (`+ nl`) |
| Fichiers de dictionnaires | 61 (55 modules `src/lib/i18n*.ts` + 6 dans `i18n/public/`) |
| Clés traduites | 2 420 (2 139 staff + 401 invité) |
| Messages fonctions (interpolation) | 205 |
| Pages staff | 88, dont 70 importent un dictionnaire |
| Pages publiques | 22 rendues serveur (`csr = false`), 29 hors groupes staff |
| Tests i18n | 56, tous verts (15 staff + 41 public) |
| Formats `"fr-FR"` en dur | 60 occurrences dans 57 fichiers |
| Libellés français en dur | ≥ 25 dans 9 écrans staff (page Prix en tête) |
| Utilitaires CSS directionnels | 235 dans 40 fichiers (`ml-`, `pr-`, `text-right`, `border-r`…) |
| E-mails transactionnels | français uniquement (réservation, facture, relevé, lien magique) |
| Poids client | un écran staff embarque ses libellés dans les 5 langues (ex. 8,3 Ko gzip) |

Le socle actuel est fiable : typage `Record<Langue, Traductions>` exhaustif,
repli français déterministe, `<html lang>` corrigé par surface, `hreflang` sur
l'accueil et l'aide. Il n'est pas modulable : ajouter une langue exige de
synchroniser six listes et d'éditer 61 fichiers.

## Problème

1. **Coût par langue** : ~2 420 chaînes réparties dans 61 fichiers, aucune
   extraction, aucun catalogue par langue.
2. **Pluriels** : les `(s)` ad hoc (« entrée(s) », « jour(s) ») sont faux en
   polonais, russe, ukrainien et arabe.
3. **RTL** : aucun `dir`, 235 utilitaires physiques à migrer.
4. **Détection** : pas d'`Accept-Language` ; un visiteur étranger sans cookie
   voit le français.
5. **Variantes** : `pt-BR`/`pt-PT`, `zh-CN`/`zh-TW` impossibles (correspondance
   exacte du code).
6. **Formats** : 60 `"fr-FR"` en dur → dates et montants français même en
   anglais ou en allemand.
7. **E-mails** : un voyageur qui réserve en anglais reçoit un e-mail français.
8. **Poids** : les 5 langues staff sont embarquées dans chaque chunk.

## Objectifs

- **O1** — Un registre unique des langues (code BCP-47, nom natif, sens
  d'écriture, locale `Intl`, vague de déploiement).
- **O2** — Un fichier par langue et par surface ; ajouter une langue = déposer
  un fichier + une entrée de registre, sans toucher aux écrans.
- **O3** — Ne charger que la langue active : catalogue serveur pour
  l'invité/public, chaînes sérialisées pour le staff.
- **O4** — Pluriels corrects, dates/nombres/montants localisés, RTL.
- **O5** — 18 langues côté invité/public à terme, en quatre vagues.
- **O6** — Staff : les 18 mêmes langues, sélectionnables dès la livraison du
  moteur, avec repli par clé sur le français et traduction complétée par
  vagues.
- **O7** — Zéro régression visuelle ou fonctionnelle sur les 6 langues
  existantes.

## Périmètre

### Inclus

- Surfaces **invité** : vitrine, réservation, aide, retour, maintenance,
  espace voyageur, guide, questionnaire, police, contrat, facture.
- Surfaces **staff** : 88 pages `/hote`, `/presta`, `/proprio`, `/commercial`,
  `/support`, `/supervision`, connexion, 2FA.
- **Contenu** : guide voyageur, pages de site, annonces (le modèle est déjà
  multilingue, `PageSite.langues`).
- **Transactionnel** : e-mails et SMS aux voyageurs.
- **SEO** : `canonical`, `hreflang`, sitemap pour toutes les pages publiques.

### Exclu (pour cette version)

- Sous-chemins de locale (`/en/…`) : on conserve `?lang=` + cookie.
- Devises multiples : les montants restent en euros, seuls les formats changent.
- Traduction automatique en production : la traduction reste humaine ou
  assistée puis relue.
- Langues régionales (breton, corse, occitan) et langues des DOM.
- Traduction staff complète avant activation : le repli français par clé et
  la mention « bêta » sont assumés pour livrer les 18 langues sans attendre.

## Décisions proposées (à valider)

| # | Décision | Justification |
|---|---|---|
| D1 | **18 langues sur les deux surfaces** | Union des deux top 10 + japonais. Le staff expose les 18 locales dès le moteur livré ; la traduction staff (2 139 clés/langue) se complète par vagues, avec repli par clé sur le français et mention « bêta » tant que la locale n'est pas complète. |
| D2 | **Catalogues par locale**, français = source typée | Un fichier `fr.ts` sert de contrat ; les autres locales sont typées sur lui. |
| D3 | **Messages = données** (ICU réduit), plus de fonctions | Les fonctions ne traversent pas la sérialisation SvelteKit ; ICU règle les pluriels. |
| D4 | **Chargement par section** côté serveur ; `t` sérialisé pour le staff | Le client ne reçoit que la langue active et que l'écran courant. |
| D5 | Résolution `?lang=` → cookie → `Accept-Language` → `fr` | Le cookie reste prioritaire ; la négociation couvre la première visite. |
| D6 | **RTL** par `dir` + propriétés logiques Tailwind | 235 utilitaires à migrer, une seule fois. |
| D7 | Conserver `?lang=` (pas de sous-chemins) | Changement minimal ; `hreflang` systématique compense. |
| D8 | **Aucune migration base** | Les codes langues sont stockés en `jsonb` sans contrainte. |

## Langues cibles

### Socle invité — 18 langues

| # | Code | Langue | Vague | RTL | Justification |
|---|---|---|---|---|---|
| 1 | `fr` | Français | existant | — | 65 % des voyageurs Airbnb France restent en France |
| 2 | `en` | Anglais | existant | — | US, UK, Canada, international |
| 3 | `de` | Allemand | existant | — | 1ʳᵉ clientèle internationale Airbnb France 2025 |
| 4 | `nl` | Néerlandais | existant | — | Pays-Bas, Belgique |
| 5 | `es` | Espagnol | existant | — | Espagne, Amérique latine |
| 6 | `it` | Italien | existant | — | Italie, Suisse |
| 7 | `pt` | Portugais | 1 | — | Portugal, Brésil |
| 8 | `pl` | Polonais | 1 | — | 40 M de natifs en Europe, forte croissance |
| 9 | `ru` | Russe | 1 | — | 110 M de natifs en Europe ; à valider par les données |
| 10 | `zh-CN` | Chinois simplifié | 2 | — | 560 k nuitées hôtels France 2024 |
| 11 | `ja` | Japonais | 2 | — | 310 k nuitées hôtels France 2024 |
| 12 | `ar` | Arabe standard | 2 | oui | Golfe, Maghreb ; RTL |
| 13 | `uk` | Ukrainien | 3 | — | 33 M de natifs en Europe |
| 14 | `ro` | Roumain | 3 | — | 24 M de natifs en Europe |
| 15 | `hi` | Hindi | 4 | — | Top 10 mondial ; volume France à prouver |
| 16 | `bn` | Bengali | 4 | — | Top 10 mondial ; volume France à prouver |
| 17 | `id` | Indonésien | 4 | — | Top 10 mondial ; volume France à prouver |
| 18 | `ur` | Ourdou | 4 | oui | Top 10 mondial ; RTL ; volume à prouver |

**Vague 4 conditionnée** : `hi`, `bn`, `id`, `ur` ne sont déployées que si les
données voyageurs (nationalités `fiches_police`, langue du cookie, pays de
réservation) dépassent 0,5 % des séjours ou si un segment cible le justifie.

### Optionnelles (hors socle)

| Code | Langue | Condition |
|---|---|---|
| `tr` | Turc | clientèle turque en France, si volume |
| `ko` | Coréen | clientèle coréenne, si volume |
| `sv`, `da`, `fi` | Scandinave | uniquement si une zone précise le justifie |

### Staff — 18 langues

Les mêmes 18 locales que l'invité, sur les 88 pages `/hote`, `/presta`,
`/proprio`, `/commercial`, `/support` et `/supervision`, plus la connexion et
la 2FA.

- **Sélection immédiate** : le sélecteur staff liste les 18 locales dès que le
  moteur est livré (fin P3), sans attendre les traductions.
- **Repli par clé** : une clé non encore traduite s'affiche en français ; une
  page n'est jamais vide ni bloquée.
- **Mention « bêta »** : tant qu'une locale staff n'est pas complète, elle est
  marquée dans le sélecteur ; la complétude est suivie par `i18n:etat`.
- **Volume** : 2 139 clés par locale staff, soit **38 502 chaînes** pour les 18
  locales (contre 7 218 côté invité). C'est le coût assumé de cette décision.
- **Priorité de traduction staff** : les 5 locales historiques restent
  complètes en permanence ; les vagues 1 à 4 complètent les autres, dans le
  même ordre que l'invité.
- **Exception RTL** : `ar` et `ur` sont servis au staff avec `dir="rtl"` ; les
  écrans denses (planning, tableaux, factures) sont audités avant activation.

## User stories

### US1 — Visiteur étranger (P1)

En arrivant sur la vitrine ou la réservation depuis un navigateur allemand,
le visiteur voit la page dans sa langue sans cliquer, et peut changer de
langue ; son choix persiste.

**Test indépendant** : requête `Accept-Language: de-DE` sans cookie →
page en allemand ; puis `?lang=pt` → portugais ; le cookie `lcd_langue`
garde `pt` sur les pages suivantes.

### US2 — Voyageur (P1)

Un voyageur reçoit son lien de séjour, son guide, son formulaire d'incident
et ses e-mails dans la langue qu'il a choisie ou que son navigateur indique.

**Test indépendant** : ouvrir `/voyageur?lang=ar` → interface RTL, textes
arabes, e-mail de confirmation en arabe.

### US3 — Staff (P1)

Le staff choisit n'importe laquelle des 18 langues, y compris le polonais,
le chinois ou l'arabe. Changer de langue ne recharge que la langue active ;
une locale encore partielle affiche le français en repli et porte la mention
« bêta ».

**Test indépendant** : `/hote/planning?lang=pl` → libellés polonais, repli
français sur les clés non traduites, poids JS inférieur ou égal à l'existant ;
`/hote/planning?lang=ar` → tableaux en RTL sans débordement.

### US4 — Exploitation (P2)

L'exploitant peut voir la couverture par langue, exporter les chaînes
manquantes, importer une traduction relue, et la CI refuse une langue
incomplète.

**Test indépendant** : `npm run i18n:etat` liste les clés manquantes ;
une clé absente fait échouer `npm test`.

## Exigences fonctionnelles

- **FR-001** — Un registre unique `src/domain/langue.ts` expose, pour chaque
  locale : code BCP-47, nom natif, sens d'écriture, locale `Intl`, vague,
  surfaces autorisées.
- **FR-002** — `LANGUES`, `LANGUES_VOYAGEUR`, `LANGUES_PUBLIQUES`,
  `LANGUES_GUIDE` et les listes de noms sont dérivées de ce registre ; aucune
  duplication.
- **FR-003** — Un catalogue par locale et par surface :
  `src/lib/i18n/catalogues/invite/<locale>.ts` et
  `…/staff/<locale>.ts`. Le français est la source typée.
- **FR-004** — Aucun écran n'importe un dictionnaire : la page reçoit ses
  chaînes par `data.t` (staff) ou par le rendu serveur (invité).
- **FR-005** — Le chargement d'une section ne charge que la locale active ;
  le cache serveur est par (surface, locale, section).
- **FR-006** — Les messages dynamiques utilisent un format ICU réduit :
  interpolation `{nom}`, pluriel `{n, plural, …}`, nombre `{n, number}`,
  date `{d, date}`. `Intl.PluralRules` native, aucune dépendance runtime.
- **FR-007** — Toute date, heure, nombre ou montant passe par
  `src/lib/i18n/formater.ts` ; aucun `"fr-FR"` en dur dans `src/routes`.
- **FR-008** — La résolution de langue suit : `?lang=` valide → cookie
  `lcd_langue` → `Accept-Language` (meilleur match BCP-47) → `fr`.
- **FR-009** — `pt-BR` replie sur `pt`, `zh-TW` sur `zh-CN` (ou `zh-Hant` si
  ajouté), `en-GB` sur `en` ; le repli est testé.
- **FR-010** — `<html lang>` et `<html dir>` reflètent la langue réellement
  rendue, y compris pour les surfaces staff.
- **FR-011** — Les 235 utilitaires CSS directionnels sont remplacés par leurs
  équivalents logiques (`ms-`, `me-`, `ps-`, `pe-`, `start-`, `end-`,
  `text-start`, `border-s`…) ; audit a11y et captures avant/après.
- **FR-012** — Les e-mails et SMS transactionnels sont localisés : réservation,
  facture, relevé, lien magique, rappels. La langue est celle du voyageur.
- **FR-013** — Le contenu (guide, page de site, annonce) accepte les nouveaux
  codes sans migration ; le repli contenu reste la langue par défaut du guide.
- **FR-014** — Toutes les pages publiques émettent `canonical` et
  `hreflang` pour chaque langue servie, plus `x-default`.
- **FR-015** — Le sitemap liste les variantes `?lang=` des pages publiées.
- **FR-016** — Une langue **invitée** ne peut pas être publiée incomplète :
  test de parité clé par clé, aucune valeur vide, aucun texte français
  résiduel détecté par heuristique sur les locales non françaises.
- **FR-017** — Le staff sert les 18 locales dès le moteur livré ; une locale
  incomplète est autorisée avec repli par clé sur le français et mention
  « bêta » dans le sélecteur. La complétude est publiée par `i18n:etat`.
- **FR-017b** — Le sélecteur staff liste les 18 locales dans l'ordre du
  registre, avec le nom natif et la mention « bêta » si la couverture est
  inférieure à 100 %.
- **FR-018** — Le budget JS est conservé : aucun chunk ne dépasse 200 Ko gzip ;
  la page staff ne embarque plus les langues inactives.
- **FR-019** — Une pseudo-locale `en-XA` (accentuée, +30 % de longueur) est
  disponible en développement pour détecter les débordements.
- **FR-020** — `npm run i18n:etat` produit un rapport : clés par locale,
  manquantes, obsolètes, fonctions restantes.

## Exigences non fonctionnelles

- **Perf** : aucune régression sur les cibles (voyageur < 50 Ko gzip,
  staff < 200 Ko) ; le staff ne télécharge que la locale active.
- **A11y** : `lang`/`dir` corrects, contrastes et cibles ≥ 44 px conservés,
  audit axe sur chaque vague.
- **SEO** : `hreflang` réciproque, `x-default`, canonical stable.
- **Fiabilité** : repli par clé sur le français, jamais de texte vide ni de
  clé brute affichée ; le rendu ne doit jamais échouer faute de langue.
- **Maintenabilité** : ajouter une langue = 1 fichier + 1 entrée de registre ;
  ajouter une clé = 1 ligne dans le français, la CI signale les autres locales.

## Critères d'acceptation

- **SC-001** — Les 56 tests i18n existants passent sans modification de
  comportement.
- **SC-002** — Ajouter `pt` ne modifie aucun fichier de route : uniquement le
  registre et `catalogues/invite/pt.ts`.
- **SC-003** — Un écran staff dans une locale complète ne contient plus aucun
  libellé français (test de fuite) ; dans une locale partielle, les clés non
  traduites s'affichent en français, jamais vides ni brutes.
- **SC-004** — Les pluriels `pl`, `ru`, `uk`, `ar` sont corrects pour 1, 2, 5
  et 21 (tests dédiés).
- **SC-005** — La page `/voyageur?lang=ar` est en RTL, sans débordement, avec
  un e-mail de confirmation en arabe.
- **SC-006** — Le chunk JS d'un écran staff ne contient plus qu'une langue.
- **SC-007** — Toutes les pages publiques ont `canonical` + `hreflang`.
- **SC-008** — `npm run i18n:etat` liste 0 clé manquante pour les locales
  publiées.
- **SC-009** — Le sélecteur staff liste les 18 locales ; la couverture de
  chaque locale est affichée et aucune page staff ne casse en `pl`, `zh-CN`,
  `ja` ou `ar`.
- **SC-010** — Le coût de traduction staff est connu : 38 502 chaînes à
  terme, suivi par locale dans `i18n:etat`.

## Risques

| Risque | Impact | Mitigation |
|---|---|---|
| Migration de 2 420 clés casse un écran | Élevé | Migration à iso-contenu, snapshots, revue par écran, drapeau de repli |
| ICU réduit ne couvre pas un cas | Moyen | Tests sur les 4 familles de pluriels ; échappement documenté |
| RTL casse la mise en page | Moyen | Pseudo-locale, captures, audit, migration CSS logique progressive |
| Traductions de mauvaise qualité | Moyen | Relecture native par vague, glossaire, captures contextuelles |
| Coût des vagues 3-4 | Moyen | Porte de décision par les données, pas par le top mondial |
| Volume staff : 38 502 chaînes | Élevé | Repli par clé + « bêta », mémoire de traduction, priorité aux écrans quotidiens (planning, ménage, factures) |
| Interface staff partiellement traduite | Moyen | Badge de couverture, ordre de traduction par usage réel, jamais de clé brute |
| Régression de performance staff | Faible | Budget JS en CI, mesure avant/après |

## Métriques

- Nombre de langues publiées par surface : 18 invité, 18 staff sélectionnables.
- Couverture par locale staff : 100 % sur les 5 historiques, suivie et affichée
  pour les 13 autres.
- Coût d'ajout d'une langue : fichiers touchés (cible : 2), jours (cible : ≤ 2).
- Clés manquantes en CI (cible : 0).
- Poids JS médian d'une page staff (cible : ≤ existant).
- Taux de pages avec `hreflang` complet (cible : 100 %).
- Langues réellement utilisées : distribution `lcd_langue`, `?lang=`,
  `Accept-Language`, nationalités `fiches_police`.
