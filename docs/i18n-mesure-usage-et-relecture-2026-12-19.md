# i18n - mesure d'usage des langues, porte vague 4 et politique de relecture

```text
Statut : ACTIF
Propriétaire : produit / technique
Dernière vérification : 2026-12-19
Remplace / remplacé par : -
Source de vérité : v2/src/lib/i18n/mesure-usage.ts, v2/scripts/i18n-mesurer-usage.ts, v2/scripts/i18n-compter-mots.ts
```

Cadrage P0/P9 de la spec 010 : **T002** (usage réel `lcd_langue`, `?lang=`,
`Accept-Language` sur 30 jours), **T003** (`fiches_police.nationalite` sur
24 mois), **T110** (porte de décision de la vague 4) et **T007** (politique de
relecture et budget). Le document sépare trois choses :

- **outillé et testé le 2026-12-19** : agrégation anonyme des compteurs, lecture
  des journaux HTTP, verdict de la porte, volume des catalogues ;
- **à exécuter sur la production** : aucune donnée de production (base ni
  journaux d'accès) n'est accessible depuis le poste de développement ; les
  tâches T002, T003 et T110 restent donc `[~]` ;
- **décision opérateur** : politique de relecture et budget (T007), segment
  cible éventuel pour une locale de la vague 4 (T110).

## 1. Chaîne de mesure

| Fichier | Rôle |
|---|---|
| `v2/src/lib/i18n/mesure-usage.ts` | fonctions pures : agrégation, anonymat, lecture des journaux, porte vague 4 |
| `v2/scripts/i18n-mesurer-usage.ts` | CLI `npm run i18n:mesurer` : base et journaux, sortie JSON + Markdown |
| `v2/scripts/i18n-compter-mots.ts` | CLI `npm run i18n:mots` : clés, mots et caractères des catalogues `fr` |
| `v2/tests/lib/i18n-mesure-usage.test.ts` | 24 tests (agrégation, seuil d'anonymat, nationalités, porte, journaux) |

### Sources et fenêtres

| Source | Fenêtre | Origine | Extraction |
|---|---|---|---|
| `reservations.langue` | 30 jours (`created_at`) | base | compteur par code ; colonne ajoutée par la migration 0146 (défaut `fr` pour les réservations antérieures) |
| `users.langue` (`actif = true`) | instantané | base | compteur par code ; langue choisie par les comptes staff, pas un usage voyageur |
| `fiches_police.nationalite` | 24 mois (`created_at`) | base | compteur de fiches et de séjours (`count(distinct reservation_id)`) ; normalisation NFC, espaces, majuscules ; seuil d'anonymat 5 |
| `?lang=`, cookie `lcd_langue`, `Accept-Language` | 30 jours (`--jours`) | journaux HTTP | non persistés en base ; lus dans des lignes JSON Caddy (`request.uri`, `request.headers`, `ts`, `status`) ou au format combiné |

- **Anonymat** : avec le seuil de 5 fiches, toute nationalité représentée par
  moins de 5 fiches est fondue dans la ligne « Autres » (code interne
  `__autres__`) ; la part vague 4 est calculée avant masquage et publiée
  seulement en pourcentage, jamais avec un code isolé sous le seuil.
- **Journaux** : seules les requêtes de page en 2xx/3xx sont retenues (hors
  `/_app/`, `/api/`, `/icons/`, `/.well-known/` et fichiers avec extension) ;
  `?lang=` et le cookie sont normalisés vers les codes du registre
  (`pt-BR` → `pt`) et filtrés sur les locales servies ; `Accept-Language` est
  résolu par poids `q` décroissant (`*` ignoré) vers la meilleure locale servie.
- **Données personnelles** : aucune adresse IP, aucun agent utilisateur, aucune
  adresse e-mail, aucun identifiant visiteur n'est lu ni écrit par l'outil ;
  seuls les signaux de langue listés ci-dessus sont extraits et agrégés.

### Options de `npm run i18n:mesurer`

| Option | Défaut | Effet |
|---|---|---|
| `--jours <n>` | 30 | fenêtre des réservations et des journaux |
| `--mois <n>` | 24 | fenêtre des fiches de police |
| `--seuil <n>` | 5 | seuil d'anonymat des nationalités (fiches) |
| `--journal <chemin>` | aucun | fichier ou dossier (`.log`, `.jsonl`, `.json`) ; répétable |
| `--sortie <dossier>` | `.artifacts/i18n-usage` | dossier des fichiers `i18n-usage-<étiquette>.json` et `.md` |
| `--etiquette <txt>` | date du jour | suffixe des fichiers de sortie |
| `--sans-base` | faux | n'interroge pas la base |
| `--aide` | - | affiche l'aide |

Variables : `MIGRATION_DATABASE_URL` en priorité, sinon `DATABASE_URL` (le
script npm charge `.env.local` s'il existe). Avec un rôle applicatif ordinaire,
la RLS limite les compteurs à un seul espace : la mesure multi-espaces exige un
rôle de lecture autorisé sur tous les espaces. La base indisponible rend un
code de sortie 1 (sauf `--sans-base`).

Le JSON contient `base` (disponible, erreur, distributions), `journal`
(fichiers, distributions) et `porteVague4` ; le Markdown rend les tableaux
(numérotation 1-5 avec journaux, 1-4 sans).

## 2. T002 - usage réel sur 30 jours

**Livré.** Extraction et agrégation des trois sources de navigation
(`?lang=`, cookie `lcd_langue`, `Accept-Language`) depuis les journaux
d'accès, avec filtrés pages/période/statut et résolution BCP-47. Essai sur une
fixture synthétique de 4 lignes (3 requêtes de page retenues, 1 ressource
`/_app/` ignorée) : `?lang=` → `pt` 1, `hi` 1 ; cookie → `en` 1, `pl` 1 ;
`Accept-Language` → `de` 1, `en` 1, `hi` 1 ; porte : `hi` au-dessus (33,33 %),
`bn`/`id`/`ur` indéterminés (aucune source base). Cet essai démontre le
mécanisme, ce n'est pas une mesure réelle
(`v2/.artifacts/i18n-mesurer-journal-essai-20261219.log`).

**Pourquoi T002 reste `[~]`.** Le `v2/Caddyfile` ne déclare aucun bloc `log` :
aucun journal d'accès n'est produit ni conservé en production, et le cookie
`lcd_langue`, `?lang=` et `Accept-Language` ne sont pas persistés en base (le
cookie est lu à chaque requête par `resoudreLangue`). Aucun journal de
production n'est accessible depuis le poste de développement.

**Procédure d'exécution (exploitant).**

1. Activer le journal d'accès JSON de Caddy (format par défaut de Caddy 2) dans
   `v2/Caddyfile`, sur le volume `caddy_data` déjà monté sur `/data`
   (`v2/compose.prod.yml:102-105`, aucun changement de compose requis). Exemple
   non appliqué au 2026-12-19 :

   ```text
   {$DOMAIN} {
   	log {
   		output file /data/access.log {
   			roll_size 100mb
   			roll_keep 10
   			roll_keep_for 720h
   		}
   	}
   	...
   }
   ```

   Rétention recommandée : 30 jours. Le fichier brut contient l'IP cliente et
   l'agent utilisateur (données personnelles) : accès restreint, pas de copie
   dans le dépôt.
2. Après 30 jours (ou sur la fenêtre disponible avec `--jours`), récupérer les
   lignes hors dépôt. Le conteneur s'appelle `lcd-caddy`
   (`v2/compose.prod.yml:92`) et le fichier est dans `/data` :

   ```text
   mkdir -p <dossier-hors-depot>
   docker cp lcd-caddy:/data/access.log <dossier-hors-depot>/access.log
   ```

   Les fichiers roulés par Caddy sont compressés (`/data/access-*.log.gz`) :
   les copier puis les décompresser (par exemple `gzip -d`) dans le même
   dossier hors dépôt, car l'outil ne lit que `.log`, `.jsonl` et `.json`.
   Lancer ensuite depuis `v2/` avec le rôle de lecture multi-espaces :

   ```text
   npm run i18n:mesurer -- --journal <dossier-journaux> --etiquette prod-AAAA-MM-JJ
   ```

3. Reporter les chiffres dans `docs/registres/etat-reel.md` (avec le log) puis
   passer T002 `[x]`.

## 3. T003 - nationalités des fiches de police sur 24 mois

**Livré.** Requête agrégée sur `fiches_police` (`created_at` sur 24 mois,
`group by nationalite`) avec normalisation de la saisie libre, seuil
d'anonymat et part par séjour (`count(distinct reservation_id)`). Les codes
rattachés aux pays cibles de la vague 4 sont documentés dans
`NATIONALITES_VAGUE4` (IN/IND/INDE/INDIA/BHARAT/भारत ; BD/BGD/BANGLADESH ;
ID/IDN/INDONÉSIE/INDONESIE/INDONESIA ; PK/PAK/PAKISTAN).

**Exécution locale du 2026-12-19 (21:58 UTC, non probante).**
`npm run i18n:mesurer -- --etiquette 2026-12-19-local` :
`Base ok : réservations 1 130, comptes 941, fiches 85` ; réservations 100 %
`fr` (1 130), comptes actifs 100 % `fr` (941), nationalités 100 % `FRANÇAISE`
(85), aucune valeur sous le seuil, verdict affiché « en dessous du seuil » pour
les 4 locales (part nationalités 0 %). **Cette base est la base de recette
locale** (`@lcd.test`), peuplée et vidée par les runs e2e (`reservations`
totales à 0 hors run, 1 128 puis 1 130 pendant le run ; 1 117 comptes de test).
Le résultat ne dit rien de la production : il prouve seulement l'exécution de
bout en bout (`v2/.artifacts/i18n-mesurer-20261219-local.log`,
`v2/.artifacts/i18n-usage/i18n-usage-2026-12-19-local.{json,md}`).

**Limites de lecture.** La nationalité est saisie en texte libre (les variantes
hors liste rejoignent « Autres » et le total, pas la part cible) ; les fiches
purgées selon la rétention ne sont pas comptées ; la nationalité est un
indicateur d'usage, pas une preuve d'identité.

**Procédure d'exécution (exploitant).** Sur la production, en lecture seule :

```text
npm run i18n:mesurer -- --mois 24 --etiquette prod-AAAA-MM-JJ
```

Vérifier dans le JSON `nationalites.masquees` (aucune valeur sous 5 fiches
publiée isolément) ; si le seuil de 5 masque tout, relever le seuil dans la
ligne « Seuil d'anonymat » plutôt que de baisser la protection. Archiver le
JSON/Markdown et passer T003 `[x]`.

## 4. T110 - porte de décision de la vague 4

Règle normative (`specs/010-i18n-multilingue/spec.md:136-138`) : `hi`, `bn`,
`id`, `ur` ne sont déployées que si les données réelles (langue du séjour,
nationalité des fiches de police, préférence de navigation) dépassent
**0,5 % des séjours** ou si un **segment cible** le justifie.

La porte est outillée par `evaluerPorteVague4` / `verdictPorteVague4` :

| Verdict | Condition | Conséquence |
|---|---|---|
| `au_dessus` | part ≥ 0,50 % sur au moins une source mesurée | publication autorisée, sous réserve de la relecture native |
| `en_dessous` | toutes les sources mesurées < 0,50 % | ne pas publier, sauf segment cible documenté |
| `indetermine` | aucune source mesurée (base indisponible, aucune donnée, aucun journal) | aucune conclusion ; jamais un faux `0 %` |

| Colonne du tableau | Source | Part calculée |
|---|---|---|
| Réservations | `reservations.langue` (30 jours) | réservations du code / réservations de la fenêtre |
| Nationalités | `fiches_police.nationalite` (24 mois) | séjours distincts du pays cible / séjours distincts de la fenêtre |
| Cookie | journaux, cookie `lcd_langue` (30 jours) | requêtes de page retenues dont le cookie résout vers le code |
| Accept-Language | journaux (30 jours) | requêtes de page retenues dont l'en-tête résout vers le code |

La « part max » retient la source la plus élevée ; la source gagnante est
indiquée dans le JSON (`source`).

**Segment cible.** Aucun segment cible n'est documenté à ce jour. Un segment
qui passerait la porte hors seuil doit être écrit dans ce registre (segment,
taille, source, justification) ; c'est une décision produit, pas une sortie
d'outil.

**Résultats locaux du 2026-12-19 (non probants).** Sur la base de recette :
les 4 locales ressortent « en dessous » (nationalités 0 %, réservations 100 %
`fr`, aucun journal). Sur la fixture de journaux de l'essai T002 : `hi`
« au-dessus », `bn`/`id`/`ur` « indéterminés ». Aucun des deux ne vaut verdict
de production.

**Pourquoi T110 reste `[~]`.** La grille et l'outil sont livrés ; la mesure
sur les données de production n'a pas pu être exécutée (mêmes limites que
T002/T003) et aucun segment cible n'est documenté.

## 5. T007 - politique de relecture et budget

### Volume mesuré (catalogues `fr`, source)

`npm run i18n:mots` du 2026-12-19 (log `v2/.artifacts/i18n-mots-catalogues-20261219.log`,
JSON `v2/.artifacts/i18n-mots-catalogues-20261219.json`) :

| Surface | Clés | Mots (fr) | Caractères (fr) | Sections |
|---|---|---|---|---|
| Invité | 1 282 | 7 688 | 48 930 | 29 |
| Staff | 5 419 | 22 750 | 146 907 | 91 |
| **Par locale** | **6 701** | **30 438** | **195 837** | - |
| **× 17 locales hors `fr`** | **113 917** | **517 446** | **3 329 229** | - |

Le staff pèse 74,7 % des mots (invité 25,3 %). Plus grosses sections invité
(mots) : `legales` 791, `reservation` 766, `design` 656, `tarifs` 612, `aide`
580, `voyageur` 537, `vitrine` 510, `developpeurs` 408. Plus grosses sections
staff (mots) : `prix` 1 126, `details` 1 034, `factures` 883, `rapports` 853,
`supervisionFournisseurs` 838, `administration` 774, `menage` 687, `compta`
610, `supervision` 516, `apiInterne` 511, `fils` 481, `canaux` 452, `portes`
445, `dashboard` 425, `finance` 419. Le mot est la découpe sur les espaces du
français ; le volume par langue cible peut différer (scripts non latins,
langues agglutinantes) et un prestataire peut chiffrer au caractère ou au
forfait.

### Options de relecture (à trancher par l'opérateur)

| Option | Périmètre | Coût direct | Points de vigilance |
|---|---|---|---|
| A - relecture native interne | locuteurs de l'équipe sur les CSV exportés (`npm run i18n:export <code>`, réimport `i18n:import`) | 0 € | délai ; disponibilité des locuteurs ; tracer relecteur, date et locale |
| B - prestataire | tout ou partie des 17 locales × surfaces | volume × taux | cahier des charges = critères du runbook i18n §5 ; les CSV ne contiennent que clés et textes ; prévoir un contrôle par échantillon |
| C - mixte | invité (7 688 mots/locale) en interne, staff (22 750 mots/locale) en prestataire, ou découpage par vague | selon | même traçabilité par locale |

Priorité de relecture native déjà actée dans le runbook : `zh-CN`, `ja`, `ar`,
`hi`, `bn`, `ur`, puis les autres locales. Critères : exactitude métier, ton,
longueur à l'écran, conservation des placeholders `{…}` et des branches de
pluriel ICU, marques et sigles inchangés.

### Grille de budget (scénarios arithmétiques, pas un devis)

Taux hypothétiques en €/mot HT, TVA en sus ; aucun taux prestataire n'a été
vérifié à ce jour, la grille sert à comparer des devis :

| Taux €/mot | 1 locale (30 438 mots) | 17 locales (517 446 mots) | Invité seul × 17 (130 696 mots) | Staff seul × 17 (386 750 mots) |
|---:|---:|---:|---:|---:|
| 0,04 | 1 217,52 € | 20 697,84 € | 5 227,84 € | 15 470,00 € |
| 0,05 | 1 521,90 € | 25 872,30 € | 6 534,80 € | 19 337,50 € |
| 0,06 | 1 826,28 € | 31 046,76 € | 7 841,76 € | 23 205,00 € |
| 0,08 | 2 435,04 € | 41 395,68 € | 10 455,68 € | 30 940,00 € |
| 0,10 | 3 043,80 € | 51 744,60 € | 13 069,60 € | 38 675,00 € |
| 0,12 | 3 652,56 € | 62 093,52 € | 15 683,52 € | 46 410,00 € |

### Décision à enregistrer

À compléter par l'opérateur : mode choisi (A, B ou C), périmètre (surfaces,
locales, vagues), budget plafond, relecteur ou prestataire, échéance. T007
reste `[~]` tant que cette décision n'est pas prise ; le volume et la grille
sont prêts.

## 6. Rejouer

```text
cd v2
npm run i18n:mots
npx vitest run tests/lib/i18n-mesure-usage.test.ts
npm run i18n:mesurer -- --aide
npm run i18n:mesurer
npm run i18n:mesurer -- --journal <dossier-journaux>
```

Preuves du 2026-12-19 :

- `v2/.artifacts/i18n-mesure-usage-vitest-20261219.log` : 24/24 tests ;
- `v2/.artifacts/i18n-mesurer-journal-essai-20261219.log` et
  `v2/.artifacts/i18n-usage/i18n-usage-essai-journal.{json,md}` : essai journaux
  sur fixture synthétique ;
- `v2/.artifacts/i18n-mesurer-20261219-local.log` et
  `v2/.artifacts/i18n-usage/i18n-usage-2026-12-19-local.{json,md}` : exécution
  sur la base de recette locale (non probante) ;
- `v2/.artifacts/i18n-mots-catalogues-20261219.log` et `.json` : volume des
  catalogues `fr`.

## 7. Ce qui reste après cette passe

| Tâche | Outillé le 2026-12-19 | Reste à faire | Qui |
|---|---|---|---|
| T002 | extraction et agrégation des 3 sources de journaux, essai | activer le journal d'accès, mesurer 30 jours de production | exploitant |
| T003 | requête 24 mois, anonymat, exécution de bout en bout sur recette | exécuter sur la base de production en lecture seule | exploitant |
| T110 | grille de porte, outil de verdict, tests | mesure de production + documenter un éventuel segment cible | exploitant / produit |
| T007 | volume mesuré (30 438 mots/locale), options et grille de budget | choisir politique et budget | opérateur |
