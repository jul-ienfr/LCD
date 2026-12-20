# Tasks: i18n multilingue — staff et voyageur

```text
Statut : ACTIF — clôture documentaire faite (T136) ; 18 locales livrées sur les 2 surfaces ; relecture native restante
Propriétaire : produit
Dernière vérification : 2026-12-20
Remplace / remplacé par : —
Source de vérité : specs/010-i18n-multilingue/spec.md
```

**Input**: `specs/010-i18n-multilingue/spec.md`, `plan.md`

**Tests**: obligatoires à chaque lot (parité, repli, pluriels, fuite de
français, budget JS, a11y). Une vague n'est publiée que si
`npm run i18n:etat` affiche 0 clé manquante.

## État d'avancement (2026-12-20)

### Livré

- Registre unique `v2/src/domain/langue.ts` : 18 locales, RTL, variantes BCP-47.
- Moteur ICU (`message.ts`), formats `Intl` (`formater.ts`), résolution
  `?lang=` → cookie → `Accept-Language` → fr (`resoudre.ts`).
- **18 catalogues invité complets** (sections `voyageur`, `aide`,
  `reservation`, `vitrine`, `voyageurPublic`, `maintenance`, `retour`, `site`,
  `emails`, `emailsProprietaires`, `facturePublique`, `tarifs`, `legales`,
  `composants`, `horsLigne`, `developpeurs`, `design`, `contrat`,
  `questionnaire`, `police`, `partage`, `sitePages`, `guide`,
  `conformitePublique`, `widget`), parité vérifiée par
  `npm run i18n:parite` : fr, en, de,
  nl, es, it, pt, pl, ru, zh-CN, ja, ar, uk, ro, hi, bn, id, ur.
- **Site public dans les 18 langues** : `i18n-site` lit le catalogue invité,
  plus de module autonome à six langues.
- **18 catalogues staff complets** (5 419 clés chacun, 91 sections),
  architecture `catalogues/staff/<locale>.ts` avec fusion par clé sur le
  français ; traduits depuis le fr par des sous-agents LLM, parité vérifiée
  par `npm run i18n:etat`.
- **Pages staff basculées sur `data.t`** : aucun `.svelte` n'importe de
  dictionnaire ; les appels de messages dynamiques passent par `tf()`.
- **242 fonctions de message converties en ICU** (pluriels, unités, résumés) :
  plus aucune fonction dans les catalogues, tout est sérialisable.
- Pages publiques basculées sur `data.t` (accueil, aide, réservation, suivi,
  retour, voyageur, site) : plus aucun import de catalogue dans un `.svelte`
  client ; JS client 0,56 Mo gzip, aucun chunk > 72 Ko brut.
- `dir="rtl"` sur `<html>` pour ar/ur ; `Accept-Language` actif.
- Sélecteur staff : nom natif et **couverture réelle** par locale, calculée
  côté serveur ; badge affiché sous 100 %.
- `canonical` + `hreflang` + `x-default` sur `/`, `/aide`, `/reserver`,
  `/tarifs`, `/legales`, `/retour`, `/site/[slug]` ; sitemap public et
  sitemaps de site avec alternates `hreflang`.
- **E-mails voyageur localisés** : langue persistée sur la réservation
  (`reservations.langue`, migration 0146), modèles de relance, panier
  abandonné, annulation et demande d'avis dans les 18 langues ; dates et
  montants via `Intl` ; liens de gestion et d'avis conservent `?lang=`.
- **E-mails propriétaire localisés** : facture, relance de facture et relevé
  propriétaire dans les 18 langues ; langue persistée sur `users.langue`
  (choix dans Préférences ou `/api/langue`) et figée sur `factures.langue`
  (migration 0147), repli français.
- **Page facture publique localisée** (lien signé client, `/facture/<jeton>`) :
  30 clés dans les 18 langues, langue de la facture avec `?lang=` prioritaire.
- **Page d'avis voyageur localisée** (`/avis/<jeton>`) : libellés du catalogue
  `voyageur` + 3 clés dédiées, langue de la réservation ou `?lang=`.
- **Page de consentement de suivi localisée** (`/consentement`) : 12 clés dans
  les 18 langues, résolues par `langueRequetePublique`.
- **Page tarifs localisée** (`/tarifs`) : section `tarifs` (69 clés) dans les
  18 langues, offres et notes résolues côté serveur (`data.t`, montants via le
  formateur localisé) ; aucun catalogue importé côté client.
- **Page légale localisée** (`/legales`) : section `legales` (64 clés) dans les
  18 langues, section insérée avant `dates` du catalogue invité ; le serveur
  résout `catalogueInvite(langue).legales`, les libellés nature/régime/TVA et
  la date de version passent par les formateurs localisés ; la page rend `data.t`
  avec remplacement `{nom}`/`{date}` conservé (mêmes clés que le français,
  mentions SIREN/LCEN/CNIL/CSRF et montants inchangés) ; contrôle
  `/legales?lang=en` en e2e (titre, `lang="en"`, `dir="ltr"`), avec et sans JS.
- **Page développeurs localisée** (`/developpeurs`) : section `developpeurs`
  (53 clés) dans les 18 langues, chargeur serveur `+page.server.ts`
  (`data.t`), tableaux, exemples de code et identifiants techniques
  (`lcd_`, `Authorization`, chemins `/api/v1/...`, `data-titre` du widget)
  conservés ; contrôle e2e `/developpeurs?lang=en` (titre, `lang`, `dir`) et
  `/developpeurs?lang=ar` (`dir="rtl"`), avec et sans JS.
- **Galerie design localisée** (`/design`) : section `design` (114 clés) dans
  les 18 langues, chargeur serveur `+page.server.ts` ; la page passe ses
  libellés aux composants partagés (`data.tComposants`, `data.tCommun`) ;
  contrôle e2e `/design?lang=en` et `/design?lang=ar`, avec et sans JS.
- **Page hors ligne localisée** (`/offline`) : section `horsLigne` (6 clés),
  chargeur serveur `langueRequetePublique` ; contrôle e2e
  `/offline?lang=en`. Le service worker précache `/offline` à l'installation :
  la copie hors ligne mise en cache suit la langue négociée à ce moment-là.
- **Écrans de compte localisés** (`/mot-de-passe-oublie`,
  `/reinitialiser-mot-de-passe`, `/two-factor`, `/preview/lecture-seule`) :
  sections staff `compte` (33 clés) et `lectureSeule` (8 clés) dans les 18
  langues, messages des actions serveur résolus dans la langue de la requête
  (`langueRequete`), titres à `{nom}` formatés via `formaterMessage` ;
  contrôle e2e `/mot-de-passe-oublie?lang=en`.
- **Composants partagés sans table de langues** : section invité `composants`
  (11 clés) ; `resume-prix.svelte`, `indicateur-etapes.svelte`,
  `barre-action-mobile.svelte`, `lien-evitement.svelte` et
  `selecteur-langue.svelte` ne contiennent plus de dictionnaire interne
  (l'ancien repli anglais sur 12 locales a disparu) : leurs libellés viennent
  de `data.tComposants` / `data.tCommun` via `+layout.server.ts`, et les
  pluriels « Nuit/Nuits », « Voyageur/Voyageurs » passent par ICU dans la
  langue courante (polonais, russe, ukrainien, arabe, roumain, etc.).
- **Pages voyageur à jeton localisées** (`/contrat/<jeton>`,
  `/questionnaire/<jeton>`, `/voyageur/police`, `/partage/<jeton>`) :
  sections `contrat` (32 clés, dont les 5 clauses du contrat reprises du
  domaine), `questionnaire` (28 clés, dont les 5 critères et les 5 notes),
  `police` (29 clés, dont statuts de vérification et conservation) et
  `partage` (18 clés) ; les libellés viennent de `langueRequetePublique`
  (le `?lang=` du lien est prioritaire), les montants et pourcentages passent
  par `formaterEuros` / `formaterPourcentage` du registre, les messages
  d'action (questionnaire invalide) sont renvoyés en code puis traduits, et
  les pluriels « voyageurs » / « fiches reçues » utilisent ICU dans les 18
  langues.
- **Pages du site public localisées** (`/site/<slug>/blog`, `/faq`,
  `/villes`, `/blog/<article>`) : section `sitePages` (34 clés, dont les
  libellés de navigation Blog/FAQ/Villes) ; les blocs éditoriaux
  (`BlocHero`, `BlocEquipements`, `BlocCarte`, `BlocAvis`, `BlocCta`,
  `BlocFaq`) reçoivent leurs textes de repli par la prop `libelles` au lieu
  de constantes françaises (`Bienvenue`, `Nous trouver`, `Ils ont séjourné
  ici`, `Voyageur vérifié`…), et la description par défaut du site suit la
  langue demandée.
- **Guide voyageur localisé** (`/guide/<jeton>`) : section `guide` (69 clés)
  dans les 18 langues ; les libellés de sections (arrivée, WiFi, séjour,
  départ, urgence), les 6 types d'extras, les 4 statuts, les 7 catégories de
  lieux et les textes WiFi reprennent le catalogue ; le contenu éditorial du
  guide est résolu dans la langue du visiteur avec repli sur la langue par
  défaut du logement puis le français (domaine inchangé) ; le prix des
  demandes passe par `formaterEuros` localisé, les erreurs d'action sont
  renvoyées en code puis traduites, et le fil ouvert par « écrire à l'hôte »
  prend la langue du visiteur et l'expéditeur traduit. e2e
  `guide-qr-pdf.spec.ts` vert 2/2 (avec et sans JavaScript).
- **Lien « Conformité » du pied de page localisé** : clé `commun.piedConformite`
  (28 clés dans `commun`) utilisée par l'accueil et l'aide ; contrôle e2e
  `/aide?lang=en` (`Compliance`, `href="/conformite"`).
- **Catalogue japonais réparé** : les sections anciennes de
  `catalogues/invite/ja.ts` étaient double-encodées (UTF-8 relu en CP1252 :
  `ãƒ›ãƒ¼ãƒ` au lieu de `ホーム`). 633 chaînes retranscodées sans perte,
  en-tête du fichier corrigé, contrôle automatique du fichier : 0 mojibake
  restant ; seules les valeurs japonaises ont changé, aucune clé.
- **Tableau de bord de supervision localisé** (`/supervision`) : section staff
  `supervision` (129 clés) dans les 18 langues — alertes d'exploitation, canal
  de test, événements Stripe (statuts, rejeu, ignore), tâches planifiées
  (états, durées, seuils), situation cross-tenant, cartes d'accès, santé
  système (disque, TLS, box), seuils d'alerte, escalade messagerie et
  dernières publications ; montants via `formaterEuros` localisé, listes
  d'états et types Stripe issues du catalogue, pluriels « tentatives » et
  « expire dans N jours » en ICU. `NavSuperAdmin` reçoit ses libellés par prop
  (`navigation` : 7 clés ajoutées — vue d'ensemble, fournisseurs, modules,
  voir comme, journal global, système, secrets) et les 9 pages de supervision
  les passent déjà depuis `data.tNav`.
- **Apparence, modules et « voir comme » localisés** (supervision) :
  sections staff `supervisionApparence` (64 clés : brouillon, thème, accent,
  identité, publication, historique et messages d'action), `supervisionModules`
  (26 clés : les 7 modules avec nom et détail, fermeture des routes, erreurs) et
  `supervisionVoirComme` (13 clés : aperçu par rôle, erreurs, retour). Les
  messages des actions serveur (thème inconnu, accent invalide, brouillon
  enregistré, publication refusée, version republiée, flags invalides…) sont
  résolus dans la langue de la requête, et les modules ne portent plus de table
  française dans le chargeur.
- **Aperçu des composants, maintenance et journaux localisés** (supervision) :
  sections staff `supervisionApercu` (65 clés : modes clair/sombre, thèmes,
  boutons, champs, alertes, badges, tableau, liens), `supervisionMaintenance`
  (23 clés : activation, confirmation, réouverture, règles de disponibilité,
  erreurs) et `supervisionJournaux` (24 clés : filtres, colonnes, plural
  « lignes affichées », contexte). Les noms de thèmes de l'aperçu suivent la
  langue, les messages d'action de maintenance sont traduits, et les trois
  écrans passent leurs libellés par `data.t`.
- **Supervision : les 5 dernières sous-pages localisées** (lot des
  2026-12-16) : sections staff `supervisionEspaces` (25 clés : création d'un
  espace, compte administrateur, premier logement, messages d'action),
  `supervisionTache` (38 clés : état, cadence, seuil, déclencheur, runbook,
  états et statuts, âges et durées en ICU), `supervisionWhatsapp` (16 clés :
  numéro Meta par espace, réception, webhook), `supervisionAssistant` (55 clés :
  fournisseur LLM, kill-switch, surcharges de modèles, règles de routage et
  raisons) et `supervisionFournisseurs` (153 clés : registre des cinq
  intégrations, fiches descriptives, demandes de synchronisation, affectation
  par logement, conseil par volume, alertes). Les libellés venus du domaine
  (`LIBELLES_INTENTION`, `LIBELLES_TON`, `raison`, `statut`, `sante`, capacités,
  prix, points forts, limites, motifs) sont résolus par table de clés avec repli
  sur le texte du domaine ; les alertes fournisseurs portent désormais une clé
  (`cle`/`parametres` dans `alertes-fournisseur.ts`) et l'écran les rend en ICU.
  Parité `i18n:etat` : 4 176 / 4 176 clés sur les 18 locales, placeholders
  vérifiés par le contrôle staff (0 écart).
- **Lots 4 et 5 i18n livrés (2026-12-18)** : 22 sections ajoutées au français
  (`416` clés lot 4 + `299` clés lot 5) et traduites dans les 17 autres
  locales (validation `verifier-traduction.cjs` : `OK` pour chaque locale) ;
  catalogues staff à **5 105 / 5 105 clés** sur les 18 locales (lot 6a inclus).
  Écrans migrés vers `data.t` + façades `i18n-*` : `/proprio`,
  `/proprio/preuves`, `/proprio/releves`, `/commercial`,
  `/commercial/prospects/[id]`, `/support`, `/support/[id]`, `/secrets`,
  `/systeme`, `/journal`, `/conformite` (langue exposée par le `load`),
  `/voyageur` (fiche de police et boutons via `tPolice`/`tVoyageur`),
  pages d'erreur (`+error.svelte`, `hote/+error.svelte`,
  `erreur-surface.svelte`, `tErreurs` dans `+layout.server.ts`). Repli
  serveur de `/reserver` aligné sur `"LCD"`. Scan automatique des `.svelte`
  hors `/hote` (hors `<script>` et commentaires) : 0 ligne accentuée.
  Contrôles du 2026-12-18 : `npm test` 683 fichiers / 4 794 passés, 5 ignorés ;
  `npm run build` vert ; `npm run check` 0 erreur dans `src/` (22 erreurs
  restantes dans 5 fichiers scratch `tmp-*.ts` d'autres sessions).
- **Lot 6a i18n livré (2026-12-18)** : 192 clés ajoutées au français dans
  12 sections (`fils` 39, `administration` 57, `logements` 4, `details` 43,
  `canaux` 16, `extras` 6, `audit` 5, `integrations` 3, `annonce` 1,
  `proprietaires` 14, `inventaire` 2, `stocks` 2) et traduites dans les
  17 autres locales (validation `verifier-traduction.cjs` : `OK` pour chaque
  locale) ; catalogues staff à **5 105 / 5 105 clés** sur les 18 locales
  (`npm run i18n:etat` 0 manquante, 0 obsolète ; `i18n:parite` et
  `i18n:placeholders` OK). Écrans migrés : `/hote/notifications`,
  `/hote/onboarding` (chrono localisé dans la page, `chrono-onboarding.ts`
  intact), `/hote/utilisateurs`, `/hote/logements`,
  `/hote/logements/[id]`, `/hote/messages/fils` et `[id]`,
  `/hote/planning/canaux` (dont prix fixe/pourcentage), `/hote/extras`,
  `/hote/audit`, `/hote/integrations`, `/hote/annonce`,
  `/hote/proprietaires` (bloc litiges), `/hote/inventaire`,
  `/hote/stocks`, avec leurs `+page.server.ts`. Scan des littéraux accentués
  restants dans `src/routes/hote` : 156 entrées résiduelles hors lot 6a
  (principalement `factures`, `perimetre`, `securite`, `planning`, `prix`,
  `+page.server.ts`, `design/domaine`, `menage/[id]`, `portes`, `sorties`,
  `sinistres`) ; les écrans du lot 6a n'ont plus que des faux positifs de
  commentaire ou `logements/[id]/calendrier/+server.ts` (hors lot).
  Contrôles du 2026-12-18 : `npm test` 685 fichiers / 4 802 passés, 5 ignorés ;
  `npm run build` vert ; `npm run check` 0 erreur dans `src/` et `e2e/`
  (13 erreurs dans 5 scripts scratch `tmp-*.mts` à la racine, d'autres
  sessions) ; e2e ciblés sur build de production (11 specs × js et sans-js :
  `audit`, `extras`, `inventaire`, `stocks`, `preferences`, `utilisateurs`,
  `onboarding-chrono`, `planning-prix`, `api-integrations`, `annonce`,
  `messages`) : **26/26 verts**.
- **Lot 6 — contrôle qualité des 192 clés staff (2026-12-18)** : audit direct
  des 192 clés du lot 6 dans les 17 locales hors `fr` : 192/192 présentes,
  0 placeholder cassé, 0 valeur vide, 0 accolade déséquilibrée, 0 fonction,
  catégories de pluriel conformes. 148 valeurs corrigées le 2026-12-18 à
  11:39 : `uk` (115 valeurs remplacées par la livraison sous-agent, plus
  naturelle que la version machine — dont 181/192 identiques au dépôt) ;
  `pl` (`J-7` → `D-7`) ; notations relatives françaises `J-7`/`J-1`/`J+1`
  remplacées (`de` → `T-7`/`T-1`/`T+1`, `es`/`ja`/`ar`/`ur` →
  `D-7`/`D-1`/`D+1`, retrait de la mention en `ru`, reformulation en
  `zh-CN`) ; formats de date français `AAAA-MM-JJ` → `YYYY-MM-DD` en `ar`
  et `ur` ; ajout de la branche ICU `one` (même texte que `other`) aux
  8 clés plurielles de `ja` et `zh-CN` (`administration.oPackInstalle`,
  `audit.actionsSurJours`, `fils.notifResume`, `fils.notifPage`,
  `fils.notifNonLus`, `fils.notifBrouillons`, `logements.nombreLogements`,
  `extras.paginationCompte`). Les masques `AAAA-MM-DD` (`es`, `pt`),
  `AAAA-MM-GG` (`it`) et `AAAA-LL-ZZ` (`ro`) sont les formats locaux
  légitimes, conservés. Preuves du 2026-12-18 : `npm run i18n:etat` 18/18
  locales à 5 105/5 105 clés (0 manquante, 0 obsolète, 0 fonction) ;
  `npm run i18n:placeholders`, `npm run i18n:emails`, `npm run i18n:parite`
  OK ; `npm run i18n:rtl` 0 restant ; `npm test` 685 fichiers / 4 802 passés
  / 5 ignorés ; `npm run build` vert ; `npm run check` 0 erreur,
  0 avertissement. Limite : relecture native non faite.
- **Lot 7a i18n livré — factures (2026-12-18)** : 42 clés ajoutées à la
  section `factures` (`erreurTva` … `raisonDepenseNonCorrespondante`) et
  traduites dans les 17 autres locales ; catalogues staff à **5 147 / 5 147
  clés** (`npm run i18n:etat` 18/18, 0 manquante, 0 obsolète). Écrans
  migrés : `/hote/factures` (`creer`, `relancer` avec relances plurielles
  composées et `relancesResume`), `/hote/factures/[id]` (load, `statut` avec
  libellé localisé, `paiement`, `rembourser`, `envoyer`,
  `emettreElectronique`), modes de paiement localisés côté serveur
  (`virement`/`cb`/`especes`/`cheque`/`stripe`/`crypto`/`modeAutre`),
  `/hote/factures/entrantes` (raisons d'échec localisées),
  `/hote/factures/[id]/litige` (404 localisé, repli logement), endpoint
  `/hote/factures/[id]/rembourser` (`apiParametresRequis`,
  `remboursementEchec`), placeholder TVA (`autoTaux`) et résumé (`resume`)
  de la liste. Audit direct de la section `factures` (203 clés × 18 locales,
  esbuild + vrai `formaterMessage`) : 0 problème (parité, placeholders,
  non-vide, non-identique FR ≥ 40, rendu n=0/1/2/5). Assertions e2e
  ajustées (`relances? envoyées?`, `Statut mis à jour : Émise.`).
  Contrôles du 2026-12-18 : `npm run check` 0 erreur / 0 avertissement ;
  `npm test` 685 fichiers / 4 802 passés, 5 ignorés ; `npm run build` vert ;
  e2e ciblés sur build de production (`factures`, `conformite-2026`, js et
  sans-js) : **6/6 verts** (3,0 min).
- **Fuite de français corrigée hors lot** (reglages-equipe) : `de`, `es`, `it`
  avaient gardé le français dans les branches `plural` de `sessionsOuvertes` et
  `presta.resume` (et `it` sans pluriel pour `integrations.webhooks`,
  `intervenants.resume` en `de/es/it`) ; textes traduits, toutes les branches de
  pluriel de la langue présentes.
- **Zéro `fr-FR` en dur dans `src/routes`** (FR-007) : les 50 occurrences
  restantes (staff, proprio, supervision, accueil, maintenance, client) passent
  par `src/lib/i18n/formater.ts` avec le code de langue du registre.
- **Utilitaires directionnels migrés** (FR-011) : `text-start/end`, `ms-/me-`,
  `ps-/pe-`, `start-/end-`, `border-s/e` dans 95 fichiers (487 lignes) ;
  audit `npm run i18n:rtl` (script `i18n-rtl-audit.ts`, migration
  `i18n-rtl-migrer.ts`) : 0 restant, le CSS critique généré
  (`src/lib/css-critique-*.ts`, sortie de `scripts/extraire-css-critique.mjs`)
  est exclu du contrôle comme `app.css`.
- **PDF du guide Unicode** : Noto Sans (latin/cyrillique) et Noto Sans CJK SC
  embarqués par `pdf-lib` + fontkit, sous-ensemble par document ; libellés de
  sections depuis le catalogue. Les écritures arabes et indiennes (ar, ur, hi,
  bn) renvoient un message localisé : `pdf-lib` ne façonne pas ces écritures
  (liaisons arabes, conjoints indiens), un PDF serait illisible.
- `Vary: Accept-Language, Cookie` sur les réponses publiques mises en cache.
- Pseudo-locale `en-XA` (`?lang=en-XA`, développement uniquement) : accents,
  encadrement et +30 % de longueur, placeholders ICU préservés.
- Tests (2026-12-16) : suite unitaire 4 794 passés, 5 ignorés, 0 échec
  (683 fichiers) ; `npm run build` vert ; `npm run check` vert (0 erreur,
  0 avertissement) ; tests i18n ciblés verts (`i18n-staff`, composants
  partagés, sections jeton et guide : 35/35) et e2e `public.spec.ts` vert 24/24
  (12 cas js et sans-js), dont `/legales`, `/developpeurs`, `/design`,
  `/mot-de-passe-oublie`, `/offline` et le pied de page « Conformité » en
  anglais, plus `/developpeurs` et `/design` en arabe (titre, `lang`, `dir`
  localisés). Plus gros chunk client : 26,6 Ko gzip (mesure du 15) ; aucun
  catalogue (staff, invité ou e-mail) dans `build/client`.
- `npm run i18n:etat` : 18 / 18 locales, 5 419 / 5 419 clés chacune
  (0 manquante, 0 obsolète, 0 fonction)
  (total invité : 1 285 clés par locale : `legales` 64, `composants` 11,
  `horsLigne` 6, `developpeurs` 53, `design` 114, `contrat` 32,
  `questionnaire` 28, `police` 29, `partage` 18, `sitePages` 34,
  `conformitePublique` 28 (dont 15 pour les cinq obligations), `widget` 10,
  `guide` 69 et `commun` 28 incluses, 0 manquante, 0 en trop, placeholders
  `{nom}`, `{date}`, `{ref}`, `{debut}`, `{fin}`, `{heure}`, `{recues}`,
  `{total}`, `{numero}`, `{note}` et pluriels ICU `{n, plural, …}`
  conformes ; contrôles du 2026-12-19 sur les 17 locales non françaises).
- `npm run i18n:emails` : 18 / 18 locales, 31 clés `emails` + 18 clés
  `emailsProprietaires` + 30 clés `facturePublique`, placeholders et
  catégories de pluriel vérifiés.
- `npm run i18n:placeholders` : mêmes placeholders ICU et branches de pluriel
  que le français, sur tout le catalogue invité (pas seulement les e-mails) ;
  branché en CI avant le build, gardé par `tests/ci/workflows.test.ts`. Le
  parseur ignore les littéraux des branches `plural`/`select` (`one {Nuit}`)
  qui n'ont jamais été des placeholders et ne collecte que les `{n}`
  imbriqués.
- **Export/import CSV de relecture** : `npm run i18n:export [locale…]` écrit
  un fichier par surface et locale dans `exports/i18n/` (hors git) ;
  `npm run i18n:import <locale> --appliquer` réinjecte les traductions
  corrigées dans le catalogue TypeScript, simulation par défaut.
- CI : les quatre contrôles i18n tournent avant le build ; `i18n:etat` échoue
  désormais sur une clé staff manquante, et un test garde cet ordre.
- **Lot 8 i18n livré — 14 sections staff câblées (2026-12-19)** : 188 clés
  ajoutées par locale dans 14 sections (`perimetre`, `dashboard`, `prix`,
  `finance`, `etats-des-lieux`, `entretien-domaine`, `planning`,
  `exploitation`, `compta`, `depenses`, `intervenants`, `phrases`, `rapports`,
  `tourisme`) et traduites dans les 17 autres locales ; catalogues staff à
  **5 293 / 5 293 clés** sur les 18 locales, 90 sections (`npm run i18n:etat`
  18/18, 0 manquante, 0 obsolète, 0 fonction ; `i18n:parite`,
  `i18n:placeholders` et `i18n:emails` OK). Routes câblées via les façades
  `i18n-<section>`, `langueRequete` et `formaterMessage` (ICU), messages
  serveur résolus dans la langue de la requête : `/hote` (`dashboard`),
  `/hote/perimetre`, `/hote/etats-des-lieux` et `[id]`, `/hote/entretien` et
  `design/domaine`, `/hote/prix`, `planning` (API calendrier et
  `logements/[id]/calendrier`), `sinistres`, `sorties`, `/hote/compta`
  (`rapprochement`, `parametres`, `simulateur`), `/hote/depenses`,
  `/hote/intervenants`, `/hote/phrases`, `/hote/rapports`, `/hote/tourisme`,
  `/hote/utilisateurs` (`rc`, via `traductionsPerimetre.erreurCompte`) et
  `api/reservations/commission` (`errReservationIntrouvable`). Scan des
  routes staff : 0 littéral réel restant du lot 8 (faux positifs de
  commentaires et autres domaines). Hors périmètre laissés littéraux :
  `routes/api/v1/disponibilites/+server.ts:58` (« Logement introuvable. »,
  API v1 hors staff) et `routes/reserver/[ref]/+page.server.ts:164`
  (« Réservation introuvable. », tunnel public). Contrôles du 2026-12-19 :
  `npm run check` 0 erreur / 0 avertissement ; `npm test` 685 fichiers /
  4 803 passés / 5 ignorés ; `npm run build` vert ; e2e ciblés sur build de
  production (`phrases`, `tourisme`, `etats-des-lieux`, `sinistres`,
  `entretien`, `rapprochement`, `utilisateurs`, `planning-prix`, `parite` en
  js et sans-js) : **24/24 verts** (12 js en 5,4 min, 12 sans-js en 5,5 min).
  Limite : relecture native non faite. Aucun commit créé, HEAD `f54b58c`.
- **Clôture des littéraux i18n restants (2026-12-19)** : dernier lot de reprise
  des chaînes françaises codées en dur dans `src/routes` et `src/lib` par
  réemploi des clés existantes (aucune nouvelle clé, aucune traduction ajoutée) —
  `/commercial` (pipeline par `traductionsStatuts`), `/proprio/preuves`
  (statuts, suppression de `LIBELLES_STATUT`), `/reserver/[ref]/checkout`
  (libellé d'échéance Stripe via `traductionsReservation`),
  `manifest.webmanifest` (langue, `dir`, noms et noms courts des raccourcis via
  `catalogueInvite`), `/supervision/assistant` (intentions, tons, raisons de
  routage par clés), `/reserver/[ref]` (types et statuts d'échéance, messages
  d'erreur et repli description), `/voyageur` (`traductionsVoyageur`,
  `catalogueInvite(...).police`), fil d'Ariane (`libelleDetail` i18n dans
  `hote/+layout.server.ts` et `hote/+layout.svelte`), et
  `lib/client/soumissions.ts` (`zh-CN`, `ja`, `ar` alignés sur les valeurs du
  catalogue invité). Scan automatique par valeur exacte des catalogues `fr`
  (staff et invité) sur `src/routes` + `src/lib` : **0 correspondance dans
  `src/routes`**, 8 correspondances staff et 5 invité dans `src/lib` (dont 2
  recoupées, soit 11 lignes uniques) confirmées faux positifs (table client
  autonome `ATTENTE_SOUMISSION` déjà localisée en 18 langues ; données internes
  de recette `ergonomie/parcours.ts` ; nom propre `Stripe` ; définitions
  `Séjour`/`Océan` de `site/templates/index.ts` et `themes.ts` ; tag interne
  `Erreur` de `telemetry.ts`) ; scan complémentaire des valeurs
  `statuts.*`/`navigation.*`/`roles.*` : 0 dans `src/routes` et `src/lib`.
  Test `tests/routes/wifi-partage.test.ts` : faux événement complété
  (`cookies.get`) après le passage de `wifi-partage.ts` à
  `langueRequete(event)`, 7/7 vert. Contrôles du 2026-12-19 : `npm run check`
  0 erreur / 0 avertissement ; `npm test` 685 fichiers / 4 803 passés / 5
  ignorés ; `npm run build` vert ; `npm run audit:js` budget OK (200 fichiers,
  1 682,7 Ko, plus gros chunk 87,2 Ko bruts / 16,6 Ko gzip) ; `npm run i18n:etat`
  18/18 locales à 5 293/5 293 clés (0 manquante, 0 obsolète, 0 fonction),
  `i18n:parite`, `i18n:placeholders`, `i18n:rtl`, `i18n:emails` verts ; e2e
  ciblés sur build de production neuf (`.artifacts/build-e2e-20261219d`, port
  4202, sans `ORIGIN`, `commercial`, `pwa`, `reservation-directe-paiement` en
  `js` et `sans-js`) : **11 réussis, 1 ignoré, 0 échec, exit 0**
  (`.artifacts/e2e-cible-20261219-1655.log`) ; porte Archify CI
  (`code-analysis check v2/src --language ts --baseline
  .archify/code-analysis-baseline.json --fail-on warning --new-only`) :
  `failing: []`, exit 0, 1 429 fichiers
  (`.artifacts/archify-check-20261219-1700.json`). Limite : relecture native non
  faite. Aucun commit créé, HEAD `f54b58c`.

- **Lot 9 i18n livré - connexion, réservation, site, widget, planning et API internes (2026-12-19)** :
  151 clés ajoutées en `fr` et traduites dans les 17 autres locales (151 × 18 =
  2 718 valeurs) : `connexion` 6 et `planning` 4 (sections staff existantes),
  nouvelle section staff `apiInterne` 116, sections invitées `reservation` 12,
  `site` 3 et `widget` 10. Catalogues à la clôture (21:37) : staff **5 419 /
  5 419 clés, 91 sections**, invité **1 268 feuilles / 29 sections** (1 267
  chaînes + le booléen `enAvant` des offres `tarifs`) sur les 18 locales =
  120 366 feuilles. Façades `src/lib/i18n-api-interne.ts`
  (`traductionsApiInterne`, 65 fichiers de routes), `src/lib/i18n-widget.ts`
  (`traductionsWidget`), `langueRequete`/`langueRequeteApi`
  (`src/lib/server/langue.ts`) et `formaterMessage` (ICU). Routes migrées :
  `login/+page.server.ts`, `reserver/[ref]/+page.server.ts` et
  `reserver/[ref]/checkout/+server.ts`, pages
  `site/[slug]/{blog,blog/[article],villes,faq}` et `site/[slug]/[[page]]`,
  `api/widget/+server.ts`, `api/calendrier/[logementId]/+server.ts` et API
  internes (cron, exports, webhooks, `api/v1/*`, santé/métriques, photos, push,
  suivi, terrain, voyageur, wifi, commissions) ; 74 fichiers de routes et 7
  fichiers `src/lib` modifiés entre 19:00 et 21:35. Portes du 19/12
  (`.artifacts/lot9-*`, exit 0) : `i18n:etat` 18/18 à 5 419/5 419 (0 manquante,
  0 obsolète, 0 fonction), `i18n:parite`, `i18n:placeholders`, `i18n:rtl` 0
  utilitaire, `check` 0 erreur / 0 avertissement, `npm test` 686 fichiers /
  4 807 passés / 5 ignorés, `build` vert, `audit-lot9` 151/151 clés
  conformes ; e2e ciblés sur build de production (`PW_SERVEUR=prod`, port 4295,
  sans `ORIGIN`, 16 specs, projet `js`) : **30 réussis, 0 échec, 3,5 min**, fin
  21:44:27 (`.artifacts/e2e-lot9-20261219.log`). Restes
  `src/routes/proprio/+page.server.ts:89` (`apiInterne.moisInvalide`) et 6 lignes
  `src/lib/server` à trier. Porte documentaire `v2/scripts/test-docs.ps1`
  19/19 (`.artifacts/test-docs-20261219-final.log`). Limite : relecture native
  non faite. Aucun commit créé, HEAD `f54b58c`.

- **Page publique `/conformite` - obligations éditoriales localisées (2026-12-19)** :
  la section invitée `conformitePublique` reçoit 15 clés par locale
  (`obligations.{enregistrement,dpe-ges,copro,taxe,police}.{titre,resume,portee}`),
  traduites dans les 17 autres locales ; catalogue invité à **1 282 clés** /
  29 sections par locale (`i18n:parite`, `i18n:placeholders`, `i18n:rtl` et
  `i18n:emails` verts). `src/routes/conformite/+page.server.ts` résout titre,
  résumé et portée dans la langue de la requête, avec repli sur le français du
  domaine ; `src/routes/hote/conformite/+page.server.ts` réutilise les titres
  localisés pour sa liste de sources. Nouveau test
  `tests/lib/i18n-conformite-publique.test.ts` (4 tests : cinq obligations
  présentes dans les 18 langues, français aligné sur le domaine, aucun repli
  français, résolution de langue et repli) et e2e `conformite-publique.spec.ts`
  enrichi d'un cas `?lang=en` : **4/4 verts** en js et sans-js sur le snapshot
  `build-e2e-conformite-20261220` (port 4210, sans `ORIGIN`). Contrôles du
  2026-12-19 : `npm run check` 0 erreur / 0 avertissement ; `npm test`
  687 fichiers / 4 811 passés / 5 ignorés ; `npm run build` vert ;
  `npm run i18n:etat` 18/18 locales (staff 5 419/5 419 clés, 0 manquante).
  Limite : relecture native non faite. Aucun commit créé, HEAD `f54b58c`.

- **E2E complet `final13` vert (2026-12-19)** : run complet sur le build figé
  `v2/.artifacts/build-e2e-final13-20261219` (`PW_SERVEUR=prod`, port 4199,
  1 worker, projets `js` et `sans-js`) : **332 tests, 324 réussis, 8 ignorés,
  0 échec, 0 flaky**, 54,9 min (22:15:20 → 23:10:19, exit 0 ;
  `.artifacts/e2e-final13-20261219.log`,
  `.artifacts/e2e-final13-20261219.exit`). Les 8 ignorés sont des tests
  opt-in ou propres à un projet : Beds24 sandbox (js et sans-js), agent local
  Home Assistant (sans-js), 3 scénarios « avec JavaScript » et impression du
  guide (sans-js), PWA (sans-js), widget (sans-js). Aucun commit créé,
  HEAD `f54b58c`.

- **Restes i18n du lot 9 soldés (2026-12-20)** : les 2 notes persistées par
  l'action `depart` de `voyageur/+page.server.ts` (lignes 309 et 330) sont
  localisées par deux clés invité ajoutées dans la section `voyageur` des 18
  catalogues (`noteMenageDepart`, `noteEtatDesLieuxDepart`, 2 × 18 = 36
  valeurs) et résolues via `dictionnaire(langue)` ; les 5 littéraux français
  de `src/lib/server` sont branchés sur `traductionsApiInterne("fr")` :
  `session.ts:35` (`accesRefuse`), `fournisseur-sync.ts:234`
  (`fournisseurDesactive`) et `:318` (`erreurInconnue`),
  `fournisseur-reconciliation.ts:149` (`erreurInconnue`), `mcp-lecture.ts:317`
  (`formaterMessage(parametreRequis, { nom: "name" })`). Catalogues :
  staff **5 419 / 5 419 clés, 91 sections** ; invité **1 285 clés /
  29 sections** par locale (1 285 × 18 = 23 130 feuilles ; total 120 672
  feuilles sur 18 locales). Nouveau test `tests/lib/i18n-notes-depart.test.ts`
  (4 tests : présence dans les 18 langues, texte français historique, aucun
  repli français, résolution et repli). Preuves du 20/12
  (`.artifacts/reval10-20261220-*`, exit 0) : `i18n:parite`,
  `i18n:placeholders`, `i18n:rtl` (0 utilitaire), `i18n:etat` 18/18 à
  5 419 / 5 419 clés (0 manquante, 0 obsolète, 0 fonction), `i18n:emails`,
  `check` 0 erreur / 0 avertissement, `typecheck` 0/0, `npm test`
  **689 fichiers / 4 840 passés / 5 ignorés**, `npm run build` vert,
  `audit:js` budget OK (plus gros chunk 87,2 Ko bruts / 16,6 Ko gzip),
  audit lot 9 `.artifacts/audit-lot9-restes-20261220.log` : **0 littéral
  restant dans `src/routes` et 0 dans `src/lib/server`** ; porte Archify CI
  exit 0 (baseline 233 entrées rafraîchie sans ajout). E2E ciblé
  `e2e/voyageur.spec.ts` sur snapshot neuf
  `.artifacts/build-e2e-restes-20261220` (port 4198, sans `ORIGIN`) :
  **2 réussis (js et sans-js), 0 échec, 1,2 min**, exit 0
  (`.artifacts/e2e-restes-20261220.log`, `.exit`). Limite : relecture native
  non faite. Aucun commit créé, HEAD `f54b58c`.

### Reste à faire

- **Relecture native** de toutes les traductions, en priorité zh-CN, ja, ar,
  hi, bn, ur : les catalogues sont complets mais traduits par LLM.
- Contenus éditoriaux du guide (sections, adresses) et des pages de site
  saisis langue par langue : l'interface est traduite et le guide résout le
  contenu dans la langue du visiteur avec repli sur celle du logement, mais la
  rédaction multilingue reste à faire côté hôte.
- SMS : aucun message automatique aujourd'hui ; les SMS partent du texte
  rédigé par l'hôte, donc rien à traduire côté moteur.

## Phase 0 — Cadrage et mesures

- [x] T001 Valider les décisions D1-D8 de `spec.md` (18 langues sur les 2 surfaces, `?lang=` conservé) — preuve 2026-12-18 : 18 locales publiées sur les 2 surfaces (`npm run i18n:parite` OK ; `npm run i18n:etat` 18/18 locales à 4 913/4 913 clés), `?lang=` couvert par `tests/lib/i18n-moteur.test.ts` et `tests/ergonomie/langue-requete.test.ts` (suite 4 794 passés).
- [~] T002 [P] Mesurer l'usage réel : distribution `lcd_langue`, `?lang=`, `Accept-Language` sur 30 jours — preuve 2026-12-19 : outil `npm run i18n:mesurer` (`v2/src/lib/i18n/mesure-usage.ts`, `v2/scripts/i18n-mesurer-usage.ts`, 24 tests verts) qui agrège les trois sources depuis des journaux JSON Caddy ou au format combiné (30 jours, pages 2xx/3xx, résolution BCP-47, aucune IP ni identifiant écrit), essai sur fixture synthétique (3 requêtes retenues, `hi` au-dessus) ; méthode et procédure dans `docs/i18n-mesure-usage-et-relecture-2026-12-19.md`. Reste : le `v2/Caddyfile` ne journalise aucune requête et aucun journal de production n'est accessible — activer le journal d'accès (volume `caddy_data`), mesurer 30 jours de production et reporter les chiffres.
- [~] T003 [P] Extraire la distribution `fiches_police.nationalite` sur 24 mois (anonymisée, agrégée) — preuve 2026-12-19 : agrégation 24 mois (`created_at`, `count(distinct reservation_id)`) avec normalisation de la saisie libre, seuil d'anonymat 5 (valeurs rares fondues dans « Autres ») et part des pays cibles de la vague 4, testée (24 tests) ; exécution de bout en bout sur la base de recette locale (85 fiches, 100 % FRANÇAISE) documentée comme non probante (`v2/.artifacts/i18n-mesurer-20261219-local.log`). Reste : exécuter sur la base de production en lecture seule (`npm run i18n:mesurer -- --mois 24`) et archiver le JSON/Markdown.
- [x] T004 [P] Figer les vagues 1-4 et la porte de décision de la vague 4 — preuve 2026-12-19 : registre 18 locales (vagues 1 à 4, `npm run i18n:etat` 18/18) et porte de décision formalisée (`spec.md:136-138`, seuil 0,5 % ou segment cible) puis outillée (`evaluerPorteVague4`/`verdictPorteVague4`, verdicts `au_dessus`/`en_dessous`/`indetermine`, jamais de faux zéro) et documentée dans `docs/i18n-mesure-usage-et-relecture-2026-12-19.md` ; la vérification sur données de production reste T110 (`[~]`).
- [x] T005 [P] Constituer le glossaire métier (logement, séjour, ménage, caution, extra, état des lieux…) — preuve 2026-12-19 : glossaire consolidé `docs/glossaire-i18n-metier.md` (6 termes × 18 locales = 108 valeurs, définitions métier, clés source et surfaces) ; traductions extraites des catalogues réels invité/staff (aucune saisie manuelle) par `v2/.artifacts/glossaire-extraire.mts`, contrôle automatique 108/108 valeurs présentes et conformes (`.artifacts/verifier-glossaire-20261219.log`, `.artifacts/glossaire-extraction-20261219.log`).
- [x] T006 Écrire la baseline : clés par surface, poids JS par page staff, tests i18n, `fr-FR` en dur, utilitaires RTL — preuve 2026-12-19 : `docs/baseline-i18n-2026-12-19.md` (valeurs mesurées, commandes et logs) : invité 1 242 clés / 28 sections, staff 5 293 clés / 90 sections à 18/18 locales ; 89 pages staff mesurées, médiane 72,3 Ko gzip, max `/hote/rapports` 87,1 Ko ; `npm test` 686 fichiers / 4 807 passés / 5 ignorés, i18n ciblés 6 fichiers / 75 tests ; `"fr-FR"` 0 chaîne dans `src/routes` (1 commentaire) et 8 lignes dans `src/lib` (3 codes, 2 commentaires, 3 données de catalogue) ; `i18n:rtl` 0 utilitaire ; `audit:js` 201 fichiers / 1 683,3 Ko, budget OK. Preuves : `.artifacts/compter-cles-20261219.log`, `.artifacts/mesure-js-staff-20261219.json`, `.artifacts/audit-js-20261219-solde.log`, `.artifacts/i18n-*-20261219-solde.log`.
- [~] T007 Choisir la politique de relecture par langue (native ou prestataire) et le budget — preuve 2026-12-19 : volume mesuré par `npm run i18n:mots` (6 701 clés et 30 438 mots par locale ; 517 446 mots pour les 17 locales hors `fr` ; staff 74,7 % des mots) et options + grille de budget (taux hypothétiques 0,04 à 0,12 €/mot, 20 697,84 € à 62 093,52 € pour les 17 locales) documentées dans `docs/i18n-mesure-usage-et-relecture-2026-12-19.md` (`.artifacts/i18n-mots-catalogues-20261219.log`). Reste : décision opérateur (mode, périmètre, budget, relecteur, échéance).

## Phase 1 — Socle moteur

- [x] T010 [P] Créer `v2/src/domain/langue.ts` : registre `LOCALES` (code BCP-47, nom natif, `dir`, `intl`, vague, surfaces) — preuve 2026-12-18 : `v2/src/domain/langue.ts` (registre `LOCALES`, 18 locales, `dir`, `intl`, vagues, surfaces) ; `tests/domain/langue.test.ts` vert.
- [x] T011 [P] Dériver `LANGUES`, `LANGUES_VOYAGEUR`, `LANGUES_PUBLIQUES`, `LANGUES_GUIDE` et les listes de noms du registre — preuve 2026-12-18 : `LANGUES`, `LANGUES_VOYAGEUR`, `LANGUES_PUBLIQUES`, `LANGUES_GUIDE` exportés par `src/domain/langue.ts` et consommés par les pages/sitemap ; `check`/`build` verts.
- [x] T012 [P] Créer `v2/src/lib/i18n/message.ts` : interpolation `{x}`, `{n, plural, …}`, `{n, number}`, `{d, date}`, échappement — preuve 2026-12-18 : `v2/src/lib/i18n/message.ts` ; `tests/lib/i18n-moteur.test.ts` vert (interpolation, pluriels ICU, formats, résolution) ; échappement implémenté et documenté en tête de `message.ts`, pas de test dédié.
- [x] T013 [P] Créer `v2/src/lib/i18n/formater.ts` : dates, heures, nombres, euros, pourcentages via `Intl` — preuve 2026-12-18 : `v2/src/lib/i18n/formater.ts` (`formaterDate`, `formaterDateHeure`, `formaterHeure`, `formaterNombre`, `formaterEuros`, `formaterPourcentage`, `formaterMois`, `formaterJourMois`) ; dates/nombres couverts par `tests/lib/i18n-moteur.test.ts`, euros/pourcentages utilisés par `tests/domain/rapports-presentation.test.ts`.
- [x] T014 [P] Créer `v2/src/lib/i18n/resoudre.ts` : `?lang=` → cookie → `Accept-Language` → `fr`, matching BCP-47 (`pt-BR`→`pt`) — preuve 2026-12-18 : `v2/src/lib/i18n/resoudre.ts` (`?lang=` → cookie → `Accept-Language` → `fr`, BCP-47) ; `tests/lib/i18n-moteur.test.ts` et `tests/ergonomie/langue-requete.test.ts` verts.
- [~] T015 Créer `v2/src/lib/i18n/charger.server.ts` : imports dynamiques par locale, cache `(surface, locale)` — preuve 2026-12-18 : pas de fichier `charger.server.ts` ; chargement par `catalogueInvite` (`catalogues/invite/index.ts`), `catalogueStaff` (`catalogues/staff/index.ts`), `fusionnerSections` et cache mémoire par locale.
- [~] T016 Créer `v2/src/lib/i18n/index.ts` : API typée `tInvite(locale)`, `tStaff(locale, section)`, `tf()`, `couverture(locale)` — preuve 2026-12-18 : pas de `src/lib/i18n/index.ts` ; API via `catalogueInvite`/`catalogueStaff`, `formaterMessage` (`message.ts`) et façades `src/lib/i18n-*.ts` (`traductionsXxx(langue)`) ; couverture par `scripts/i18n-parite-staff.ts`.
- [x] T017 Tests unitaires : repli par clé, pluriels `fr/en/pl/ru/uk/ar` (1, 2, 5, 21), formats, résolution — preuve 2026-12-19 : `tests/lib/i18n-moteur.test.ts` couvre les pluriels `fr`/`en` (one/other sur 1/2/5/21, test ajouté le 19/12), `pl` (one/few/many sur 1/2/3/5/21/22), `ru`/`uk` (1/2/5/21) et `ar` (0/1/2/3/11/21/100), les formats `Intl` et la résolution `?lang=` > cookie > `Accept-Language` ; `tests/lib/i18n-staff.test.ts` couvre la langue inconnue → français et la complétude clé par clé des 18 langues ; `tests/i18n-fuites.test.ts` couvre la complétude des clés ; `npx vitest run tests/lib/i18n-moteur.test.ts tests/lib/i18n-pseudo-locale.test.ts tests/i18n-staff.test.ts tests/lib/i18n-alternates.test.ts tests/i18n-fuites.test.ts tests/ci/workflows.test.ts` → 6 fichiers / 75 tests passés, exit 0 (`.artifacts/vitest-i18n-solde-20261219.log`).
- [x] T018 [P] Créer `v2/src/lib/i18n/pseudo-locale.ts` (`en-XA`, +30 %, accents) réservée au développement — preuve 2026-12-18 : `v2/src/lib/i18n/pseudo-locale.ts`, `?lang=en-XA` en développement uniquement ; `tests/lib/i18n-pseudo-locale.test.ts` vert.
- [x] T019 `check`, `test`, `build` — moteur non branché, aucune route modifiée — preuve 2026-12-18, recontrôlée 2026-12-20 sur l'arbre courant : `npm run check` 0 erreur / 0 avertissement (`.artifacts/ci-correctif-20261220-check.log`), `npm test` 689 fichiers / 4 840 passés / 5 ignorés et couverture 100 % (10 495/10 495 instructions, 8 761/8 761 branches, 2 180/2 180 fonctions, 9 710/9 710 lignes, `.artifacts/ci-correctif-20261220-coverage.log`), `npm run build` vert (`.artifacts/ci-correctif-20261220-build.log`) ; le moteur est désormais branché sur les routes.

## Phase 2 — Migration invité et public (US1, US2)

- [~] T020 [P] [US1] Script unique `v2/scripts/i18n-migrer.mts` : extraction des 61 fichiers vers `catalogues/` — preuve 2026-12-18 : catalogues extraits dans `catalogues/invite` et `catalogues/staff/domaines` ; le fichier `scripts/i18n-migrer.mts` n'existe pas dans le dépôt (extraction réalisée par les scripts antérieurs).
- [x] T021 [US2] Migrer `i18n.ts` (voyageur, 89 clés) vers `catalogues/invite/fr.ts` + 5 locales — preuve 2026-12-18 : `src/lib/i18n/catalogues/invite/fr.ts` section `voyageur` (107 clés) et 17 autres locales complètes ; `npm run i18n:parite` OK.
- [x] T022 [US2] Migrer `i18n/public/voyageur.ts` (58 clés) — preuve 2026-12-18 : `src/lib/i18n/public/voyageur.ts` (façade `catalogueInvite(...).voyageurPublic`).
- [x] T023 [US1] Migrer `i18n/public/vitrine.ts` (78 clés) — preuve 2026-12-18 : `src/lib/i18n/public/vitrine.ts` présent ; `tests/ergonomie/i18n-vitrine.test.ts` vert dans la suite.
- [x] T024 [US1] Migrer `i18n/public/reservation.ts` (118 clés) — preuve 2026-12-18 : `src/lib/i18n/public/reservation.ts` ; `tests/ergonomie/i18n-reservation.test.ts` vert.
- [x] T025 [P] [US1] Migrer `i18n/public/aide.ts` (27 clés) — preuve 2026-12-18 : `src/lib/i18n/public/aide.ts` ; `tests/ergonomie/i18n-aide.test.ts` vert.
- [x] T026 [P] [US1] Migrer `i18n/public/retour.ts` (24 clés) et `maintenance.ts` (7 clés) — preuve 2026-12-18 : `src/lib/i18n/public/retour.ts` et `src/lib/i18n/public/maintenance.ts` ; tests ergonomie (`i18n-public.test.ts`, `i18n-maintenance` dans la suite) verts.
- [x] T027 [US2] Basculer `/voyageur`, `/guide/[token]`, `/voyageur/police`, `/questionnaire/[token]`, `/contrat/[token]` — preuve 2026-12-18 : `/voyageur`, `/voyageur/police`, `/guide/[token]`, `/questionnaire/[token]`, `/contrat/[token]` sur `data.t` ; scan automatique des `.svelte` hors `/hote` (hors `<script>` et commentaires) : 0 ligne accentuée ; `tests/lib/i18n-voyageur-token.test.ts` et `tests/ergonomie/i18n-voyageur.test.ts` verts.
- [x] T028 [US1] Basculer `/`, `/aide`, `/reserver`, `/tarifs`, `/legales`, `/retour`, `/site/[slug]` — preuve 2026-12-18 : `/`, `/aide`, `/reserver`, `/tarifs`, `/legales`, `/retour`, `/site/[slug]` sur `data.t` ; scan automatique des `.svelte` hors `/hote` : 0 ligne accentuée ; `tests/ergonomie/i18n-public.test.ts` et `tests/lib/i18n-site.test.ts` verts.
- [x] T029 [US2] Localiser les e-mails de réservation (sujet + corps) avec la langue du voyageur — preuve 2026-12-18 : `npm run i18n:emails` OK 18 locales ; `tests/lib/i18n-emails.test.ts` vert.
- [x] T030 [US2] Localiser les e-mails facture, relevé, lien magique — preuve 2026-12-18 : `npm run i18n:emails` OK (31 clés `emails`, 18 `emailsProprietaires`, 30 `facturePublique` par locale).
- [x] T031 Tests de parité clé par clé sur les 6 locales invité — preuve 2026-12-18 : `npm run i18n:parite` OK sur les 18 locales (étendu des 6 locales initiales) ; `npm run i18n:placeholders` OK.
- [~] T032 Snapshots HTML avant/après des 22 pages publiques rendues serveur — preuve 2026-12-18 : aucun snapshot HTML avant/après dans le dépôt ; e2e publics non rejoués dans ce lot (24/24 rapportés le 2026-12-16).
- [x] T033 `check`, `test`, `build`, `audit:a11y` — lot invité vert — preuve 2026-12-19 : `npm run check` 0 erreur / 0 avertissement (17:45, `.artifacts/check-20261219-1745.log`) ; `npm test` 686 fichiers / 4 807 passés / 5 ignorés (exit 0, 17:46, `.artifacts/npm-test-20261219-1748.log`) ; `npm run build` vert (snapshot `build-e2e-20261219d` du lot 8, 16:58, source `src/` inchangée depuis 16:43:49) ; `audit:a11y` public : 26/26 routes 0 violation sur chacune des 12 locales des vagues (312 contrôles route-locale, `ar`/`ur` inclus) et cibles 8 routes × 12 locales = 96 contrôles à 0 cible < 44 px / 0 débordement ; `.artifacts/ergonomie-vagues-20261219/audits/`.

## Phase 3 — Migration staff (US3)

- [x] T040 [US3] Migrer `i18n-staff.ts` (connexion, 23 clés) et `i18n-nav.ts` (70 clés) — preuve 2026-12-18 : `src/lib/i18n-staff.ts` et `src/lib/i18n-nav.ts` sont des façades du catalogue staff ; `tNav` sérialisé dans `src/routes/+layout.server.ts` et les pages reçoivent `data.t`.
- [x] T041 [US3] Lot 3 — exploitation : `i18n-planning`, `i18n-logements`, `i18n-menage`, `i18n-missions` — preuve 2026-12-18 : façades `i18n-planning.ts`, `i18n-logements.ts`, `i18n-menage.ts`, `i18n-missions.ts` présentes dans `src/lib/`.
- [x] T042 [US3] Lot 4 — finance : `i18n-factures`, `i18n-compta`, `i18n-depenses`, `i18n-prix`, `i18n-finance`, `i18n-cautions` — preuve 2026-12-19 : les 5 façades livrées (`i18n-factures.ts`, `i18n-compta.ts`, `i18n-depenses.ts`, `i18n-prix.ts`, `i18n-finance.ts`) sont importées par 17 fichiers de routes : factures 7 (`hote/factures`, `[id]`, litige, rembourser, API PDF/Factur-X), compta 4, dépenses 1, prix 2, finance 3 (`hote/cautions`, `hote/sorties`, API commission) ; pas de module `i18n-cautions.ts` : les cautions vivent dans `finance.actionsCaution` (façade `i18n-finance`), `audit.familles.caution` et `rapports.cautionsTitre` ; `npm run i18n:etat` 18/18 à 5 293/5 293 (0 manquante) et `i18n:parite` OK (`.artifacts/i18n-etat-20261219-solde.log`, `.artifacts/i18n-parite-20261219-solde.log`).
- [x] T043 [US3] Lot 5 — administration : `i18n-utilisateurs`, `i18n-acces`, `i18n-securite`, `i18n-audit`, `i18n-entite`, `i18n-perimetre` — preuve 2026-12-19 : les 5 façades livrées (`i18n-acces.ts`, `i18n-securite.ts`, `i18n-audit.ts`, `i18n-entite.ts`, `i18n-perimetre.ts`) sont importées par 8 fichiers de routes (`hote/acces`, `hote/securite`, `hote/audit`, `hote/entite`, `hote/perimetre`, `hote/utilisateurs`) ; pas de module `i18n-utilisateurs.ts` : `/hote/utilisateurs` combine `i18n-administration` (section `administration`, 148 clés) et `i18n-perimetre` ; `npm run i18n:etat` 18/18 à 5 293/5 293 (0 manquante) et `i18n:parite` OK (`.artifacts/i18n-etat-20261219-solde.log`).
- [x] T044 [US3] Lot 6 — relation et conformité : `i18n-fils`, `i18n-voyageurs`, `i18n-relation`, `i18n-conformite`, `i18n-rgpd`, `i18n-police` — preuve 2026-12-19 : les 5 façades livrées (`i18n-fils.ts`, `i18n-voyageurs.ts`, `i18n-relation.ts`, `i18n-conformite.ts`, `i18n-verifications-identite.ts`) sont importées par 14 fichiers de routes (`hote/fils`, messages/fils, automatisations, notifications, avis, messages, objets-trouves, questionnaires, formation, police, rgpd, verifications-identite) ; pas de modules `i18n-rgpd`/`i18n-police` : `/hote/rgpd` et `/hote/police` passent par `i18n-conformite`, la section invitée `police` (29 clés) est servie par `catalogueInvite`, et `i18n-verifications-identite` couvre `/hote/verifications-identite` ; `npm run i18n:etat` 18/18 à 5 293/5 293 (0 manquante) et `i18n:parite` OK (`.artifacts/i18n-etat-20261219-solde.log`).
- [x] T045 [US3] Lot 7 — reste : tourisme, tranquillité, extras, stocks, inventaire, portes, HA, intégrations, dispatch, presta, propriétaires — preuve 2026-12-18 : façades `i18n-tourisme.ts`, `i18n-tranquillite.ts`, `i18n-extras.ts`, `i18n-stocks.ts`, `i18n-inventaire.ts`, `i18n-portes.ts`, `i18n-ha.ts`, `i18n-integrations.ts`, `i18n-dispatch.ts`, `i18n-presta.ts`, `i18n-proprietaires.ts` présentes.
- [x] T046 [US3] Basculer `+layout.server.ts` : `tNav` sérialisé, plus de fonctions — preuve 2026-12-18 : `src/routes/+layout.server.ts:61` `tNav: traductionsNavigation(langue)` sérialisé (aucune fonction : catalogues 100 % chaînes, `tmp-check-fonctions.mjs` → 0).
- [x] T047 [US3] Remplacer `const t = $derived(traductionsX(data.langue))` par `data.t` dans les 88 pages — preuve 2026-12-18 : pages staff sur `data.t` ; lot 5 ajoute `/proprio`, `/proprio/preuves`, `/proprio/releves`, `/commercial`, `/commercial/prospects/[id]`, `/support`, `/support/[id]`, `/secrets`, `/systeme`, `/journal`, `/conformite` ; scan automatique des `.svelte` hors `/hote` : 0 ligne accentuée hors `<script>` et commentaires.
- [x] T048 [US3] Supprimer les imports de dictionnaires dans les `.svelte` (70 fichiers) — preuve 2026-12-18 : scan des imports `@/lib/i18n-*` dans `src/routes/**/*.svelte` : aucun import de valeur ; seul reste un `import type { CodeErreurPresta, CodeRetourPresta }` dans `src/routes/presta/+page.svelte` (effacé au build).
- [~] T049 [US3] Supprimer `masquerFonctions` et les anciens modules (55 fichiers) — preuve 2026-12-18 : `masquerFonctions` subsiste dans `src/lib/i18n/catalogues/staff/index.ts` et les façades `i18n-*.ts` ; les anciens modules subsistent comme façades `traductionsXxx(langue)`.
- [x] T050 [US3] Vérifier qu'aucun chunk client staff ne contient plus d'une langue (grep build) — preuve 2026-12-18 : grep casse exacte de chaînes de/de/es/it/pl/ru/zh-CN/ja/ar/hi/id dans `build/client/**/*.js` : aucune occurrence (catalogues chargés côté serveur uniquement).
- [x] T051 [US3] Budget JS avant/après (`measure:js`) et `tests/budget-js.test.ts` — preuve 2026-12-18 : `tests/budget-js.test.ts` vert dans la suite (4 794 passés).
- [x] T052 [US3] Tests de fuite : aucun libellé français dans les 5 locales staff complètes — preuve 2026-12-19 : `tests/i18n-fuites.test.ts` contrôle les 2 surfaces (invité + staff) sur les 18 locales : même forme que le français (0 clé manquante / en trop), 0 valeur vide, 0 clé brute affichée, et aucune chaîne française ≥ 40 caractères laissée identique hors liste blanche motivée (10 exceptions : marques, termes techniques, pluriels invariants) ; 3 tests verts dans le run ciblé 6 fichiers / 75 tests du 19/12 (`.artifacts/vitest-i18n-solde-20261219.log`).
- [x] T053 `check`, `test`, `build`, `audit:a11y:staff` — lot staff vert — preuve 2026-12-19 : `npm run check` 0 erreur / 0 avertissement (17:45, `.artifacts/check-20261219-1745.log`) ; `npm test` 686 fichiers / 4 807 passés / 5 ignorés (exit 0, 17:46, `.artifacts/npm-test-20261219-1748.log`) ; `npm run build` vert (snapshot `build-e2e-20261219d`) ; `audit:a11y:staff` : 91/91 routes 0 violation sur chacune des 12 locales des vagues (1 092 contrôles route-locale ; audits ciblés `/hote/conformite` bn/hi et `/hote/rapports` × 12, 0 violation) et cibles staff 5 routes × 12 locales = 60 contrôles à 0 cible < 44 px / 0 débordement ; `.artifacts/ergonomie-vagues-20261219/audits/`.
- [x] T054 [US3] Ouvrir le sélecteur staff aux 18 locales du registre, avec nom natif et badge de couverture — preuve 2026-12-18 : sélecteur staff 18 locales avec nom natif et couverture — `src/routes/hote/+layout.svelte:156` et `src/routes/presta/+layout.svelte:106` affichent `option.nom` et le pourcentage `option.couverture` ; `couvertureStaff` dans `src/lib/i18n/catalogues/staff/index.ts`.
- [x] T055 [US3] Implémenter `CatalogueStaffPartiel` + repli par clé sur le français, jamais de clé brute — preuve 2026-12-18 : `CatalogueStaffPartiel` (`ProfondPartiel`) et `fusionnerSections` dans `src/lib/i18n/catalogues/staff/index.ts` ; repli français par clé ; `tests/i18n-staff.test.ts` vert.
- [x] T056 [US3] Calculer et afficher la couverture par locale (100 % = pas de badge, sinon « bêta ») — preuve 2026-12-18 : `couvertureStaff(code)` calculée serveur (`hote/+layout.server.ts:59`, `presta/+layout.server.ts:28`) ; badge sous 100 % dans les deux layouts ci-dessus ; locales à 100 % sans badge.
- [x] T057 [US3] Tests : `/hote?lang=pl` avec catalogue partiel → repli français sur les clés absentes, badge visible — preuve 2026-12-19 : les 18 catalogues étant complets (5 293/5 293 clés, 0 manquante), le scénario e2e partiel n'est plus reproductible sans muter un catalogue ; le mécanisme est couvert par le test unitaire dédié `tests/lib/i18n-fusion-staff.test.ts` (3 tests verts, `.artifacts/vitest-i18n-fusion-staff-20261219.log`) : `fusionnerSections` garde les clés françaises absentes, fusionne les objets d'un niveau (statuts) sans muter la base, rend la base si la section locale est absente/invalide ; `couvertureStaff` = 100 % sur les 18 locales et 0 % pour une langue inconnue (le badge `couverture < 100` de `hote/+layout.svelte:157-158` et `presta/+layout.svelte:104-106` n'apparaît donc que sous 100 %, cf. T054/T056 `[x]`) ; `aCatalogueStaff` vrai sur `pl`, faux sur `xx`.
- [x] T058 [US3] Vérifier que `dir="rtl"` s'applique aussi au staff pour `ar` et `ur` (sans activation des traductions) — preuve 2026-12-18 : `src/hooks.server.ts:467` écrit `<html lang="${langue}" dir="${dirDe(langue)}">` pour toutes les surfaces staff, `ar` et `ur` en `rtl`.

## Phase 4 — Pluriels, formats, RTL

- [~] T060 Convertir les 205 messages fonctions en ICU, avec tableau de correspondance relu — preuve 2026-12-18 : `tmp-check-fonctions.mjs` : 0 fonction dans `catalogues/staff/fr.ts` et `catalogues/invite/fr.ts` ; messages convertis en chaînes ICU (`formaterMessage`), `npm run i18n:placeholders` OK ; pas de tableau de correspondance versé dans `docs/`.
- [x] T061 Remplacer les 60 `"fr-FR"` en dur par `formater.ts` (57 fichiers) — preuve 2026-12-18 : grep `"fr-FR"` dans `src/routes/**/*.ts` et `*.svelte` : 0 occurrence (formateurs `src/lib/i18n/formater.ts`).
- [x] T062 Remplacer les 235 utilitaires CSS physiques par les équivalents logiques (40 fichiers) — preuve 2026-12-18 : `npm run i18n:rtl` : « Utilitaires directionnels restants : 0 ligne(s) dans 0 fichier(s) ».
- [x] T063 Écrire `dir` sur `<html>` dans `hooks.server.ts` à partir du registre — preuve 2026-12-18 : `src/hooks.server.ts:467` `dir="${dirDe(langue)}"` à partir du registre `src/domain/langue.ts`.
- [x] T064 Tests de pluriels : `pl` (one/few/many), `ru`, `uk`, `ar` (zero/two/few/many) sur 1, 2, 5, 21 — preuve 2026-12-19 : `tests/lib/i18n-moteur.test.ts` teste `pl` (1/2/3/5/21/22), `ru` (1/2/5/21), `uk` (1/2/5/21 : « 1 ніч », « 2 ночі », « 5 ночей », « 21 ніч ») et `ar` (0/1/2/3/11/21/100, catégories zero/one/two/few/many/other) ; `npx vitest run tests/lib/i18n-moteur.test.ts tests/lib/i18n-pseudo-locale.test.ts tests/i18n-staff.test.ts tests/lib/i18n-alternates.test.ts tests/i18n-fuites.test.ts tests/ci/workflows.test.ts` → 6 fichiers / 75 tests passés, exit 0 (`.artifacts/vitest-i18n-solde-20261219.log`).
- [x] T065 Captures avant/après des écrans critiques en `de` et en pseudo-locale `en-XA` - preuve 2026-12-19 : passes `reference` (10:50:43–10:54:47, 6 débordements : accueil desktop 309/318/413 px en `fr`/`de`/`en-XA`, tarifs/aide/légales mobile `en-XA` 40/117/273 px) et `final` (fin 11:34:02, exit 0) sur serveur de dev `vite`, 13 écrans critiques (`/`, `/reserver`, `/tarifs`, `/aide`, `/legales`, `/voyageur`, `/guide/<token>`, `/avis/<token>`, `/hote`, `/hote/planning`, `/hote/menage`, `/hote/factures`, `/hote/messages/fils`) × 3 locales (`fr`, `de`, `en-XA`) × 2 viewports (390×844, 1280×800) = **78 captures, 0 anomalie, 0 débordement, 0 erreur** ; sélecteur de langue de l'accueil replié dans un `<details>` compact sur desktop (`src/routes/+page.svelte`), rallonge `·` de la pseudo-locale découpée en groupes de 6 pour se replier (`src/lib/i18n/pseudo-locale.ts`, test ajouté dans `tests/lib/i18n-pseudo-locale.test.ts`), pseudo-locale branchée sur `/voyageur` (`langueDepuisParam`, `src/lib/i18n.ts`) et `/avis/[token]` (`+page.server.ts`, titres et contenus `⟦…⟧` en `en-XA` sur les 26 captures) ; artefacts `.artifacts/ergonomie-t065-20261219/rapport-reference.json`, `rapport-final.json` et captures `.artifacts/ergonomie-t065-20261219/final/{fr,de,en-XA}/{mobile,desktop}/*.png` ; `npm run check` 0 erreur / 0 avertissement, tests ciblés i18n 5 fichiers / 46 tests verts.
- [x] T066 `audit:a11y` et `audit:cibles` sur les écrans RTL-ready - preuve 2026-12-19 : run complet 12:11:05–12:39:22 sur snapshot de production du 12:07:32 (`.artifacts/build-audit-t066-20261219`, port 4201), `.exit` = `exit=0` : `lang`/`dir` RTL vérifiés sur `/`, `/reserver`, `/voyageur`, `/guide/<token>`, `/avis/<token>` en `ar` et `ur` (10/10 `lang=ar|ur dir=rtl`) ; axe-core 0 violation sur 26 routes publiques × 2 langues, 2 pages invité dynamiques × 2, 91 routes staff × 2 (238 contrôles route-locale, 0 violation, 0 serious/critical, 0 erreur ; `axe-public-{ar,ur}.json`, `axe-guest-dynamiques-{ar,ur}.json`, `axe-staff-{ar,ur}.json`) ; cibles tactiles < 44 px et débordement : 8 écrans publics × 2 langues + 5 écrans staff × 2 langues = 26 contrôles route-locale, **0 cible < 44 px, 0 débordement** (`cibles-public-{ar,ur}.json`, `cibles-staff-{ar,ur}.json`) ; correctifs : menu mobile de l'accueil en `flex-col` (`src/routes/+page.svelte`, 2 liens à 35,2/35,4 px sur `/` en `ur`), `<summary>` de `/hote/planning`, `/hote/prix` et `/hote/verifications-identite` en `inline-flex min-h-11 min-w-11` (4 cibles 238×20 px puis 15,2×44 px sur `/hote/planning` en `ar`) ; artefacts `.artifacts/ergonomie-t066-20261219/resultats.txt` et `.artifacts/t066-audits-20261219.ps1`.

## Phase 5 — Résolution et SEO

- [x] T070 Brancher `Accept-Language` dans `langueRequetePublique` et `langueRequete` — preuve 2026-12-18 : `langueRequete`/`langueRequetePublique` résolvent `Accept-Language` via `src/lib/i18n/resoudre.ts` ; `tests/ergonomie/langue-requete.test.ts` et `tests/lib/i18n-moteur.test.ts` verts.
- [x] T071 Ajouter `Vary: Accept-Language, Cookie` sur les réponses publiques — preuve 2026-12-18 : `src/hooks.server.ts:558` `entetes.set("Vary", "Accept-Language, Cookie")`.
- [x] T072 Créer le helper `alternates(url, locales)` (canonical + hreflang + x-default) — preuve 2026-12-19 : helper dans `src/lib/i18n/alternates.ts` (`canoniqueDe`, `hrefLangue`, `alternates` : canonique sans `lang` ni fragment, un lien par locale dédoublonnée, `x-default` en dernier) ; utilisé par 6 pages publiques (`/aide`, `/conformite`, `/legales`, `/reserver`, `/retour`, `/tarifs`) et le sitemap `src/routes/sitemap.xml/+server.ts` ; `tests/lib/i18n-alternates.test.ts` 5 tests verts (run ciblé 6 fichiers / 75 tests, `.artifacts/vitest-i18n-solde-20261219.log`).
- [x] T073 Appliquer aux pages publiques qui n'en ont pas : `/reserver`, `/tarifs`, `/legales`, `/retour` — preuve 2026-12-18 : `reserver`, `tarifs`, `legales`, `retour` émettent chacun `canonical` + `hreflang` + `x-default` (3 occurrences par page, vérifié dans les `+page.svelte`).
- [x] T074 Compléter le sitemap : une URL par page publiée et par langue servie — preuve 2026-12-18 : `src/routes/sitemap.xml/+server.ts` et `src/routes/site/[slug]/sitemap.xml/+server.ts` génèrent les alternates `hreflang` par langue servie (`LANGUES_PUBLIQUES`).
- [x] T075 Tests : `Accept-Language: de-DE` → allemand ; `pt-BR` → portugais ; cookie prioritaire — preuve 2026-12-18 : `Accept-Language: de-DE` → allemand, `pt-BR` → portugais, cookie prioritaire couverts par `tests/lib/i18n-moteur.test.ts` et `tests/ergonomie/langue-requete.test.ts` (verts).
- [x] T076 `check`, `test`, `build` — preuve 2026-12-18 : `npm run check` (0 erreur src), `npm test` (4 794 passés / 5 ignorés), `npm run build` verts.

## Phase 6 — Vague 1 (pt, pl, ru)

- [~] T080 [P] Traduire `pt` invité (401 clés + e-mails), relecture native — preuve 2026-12-18 : `pt` invité complet (`npm run i18n:parite` OK) ; relecture native non faite.
- [~] T081 [P] Traduire `pt` staff (2 139 clés), priorité aux 20 écrans quotidiens — preuve 2026-12-18 : `pt` staff complet (`npm run i18n:etat` 4 913/4 913) ; relecture native non faite.
- [~] T082 [P] Traduire `pl` invité + staff, relecture native, pluriels one/few/many — preuve 2026-12-18 : `pl` invité + staff complets (`i18n:parite`, `i18n:etat` 100 %) ; relecture native non faite.
- [~] T083 [P] Traduire `ru` invité + staff, relecture native, pluriels — preuve 2026-12-18 : `ru` invité + staff complets (`i18n:parite`, `i18n:etat` 100 %) ; relecture native non faite.
- [x] T084 Ajouter les 3 locales au registre (vague 1, surfaces `invite` et `staff`) — preuve 2026-12-18 : `pt`, `pl`, `ru` dans le registre `src/domain/langue.ts` (surfaces invite et staff) ; `npm run i18n:etat` 18/18 à 4 913/4 913 clés.
- [x] T085 Recette visuelle invité : 8 écrans critiques par langue — preuve 2026-12-19 : recette des vagues du 19/12 (12 locales : pt, pl, ru, zh-CN, ja, ar, uk, ro, hi, bn, id, ur) — 8 écrans invité (accueil, reserver, tarifs, aide, legales, voyageur, guide, avis) × 12 locales × 2 viewports (mobile 390×844, desktop 1280×800) = 192 captures, 0 anomalie, 0 débordement, 0 erreur, statut 200 et `lang`/`dir` conformes (`rtl` pour `ar`/`ur`) partout ; artefacts `.artifacts/ergonomie-vagues-20261219/rapport-vagues.json` (312 captures au total, `resume.anomalies=0`), `.artifacts/verif-recette-vagues-20261219.json` (verdict OK, 0 échec), `.artifacts/recette-vagues-20261219/full.exit` (`exit=0`).
- [x] T086 Recette visuelle staff : planning, ménage, factures, messages par langue — preuve 2026-12-19 : 5 écrans staff (staff-accueil, staff-planning, staff-menage, staff-factures, staff-messages) × 12 locales × 2 viewports = 120 captures, 0 anomalie, 0 débordement, 0 redirection vers `/login` ; audits par locale : staff 91/91 routes sans violation (dont audits ciblés `/hote/conformite` pour bn/hi et `/hote/rapports` pour les 12 locales, 0 violation), cibles staff 5 routes × 12 locales : 0 cible < 44 px, 0 débordement ; artefacts `.artifacts/ergonomie-vagues-20261219/rapport-vagues.json` et `audits/axe-staff-*.json`, `audits/cibles-staff-*.json`.
- [x] T087 `i18n:etat` (couverture par locale), `check`, `test`, `build`, `audit:a11y` et `audit:a11y:staff` — preuve 2026-12-19 : `npm run i18n:etat` 18/18 locales à 5 293/5 293 clés (0 manquante, 0 obsolète, 0 fonction ; pt/pl/ru inclus, 17:45, `.artifacts/i18n-etat-20261219-1745.log`) ; `npm run check` 0 erreur / 0 avertissement (17:45, `.artifacts/check-20261219-1745.log`) ; `npm test` 685 fichiers / 4 803 passés / 5 ignorés et `npm run build` verts (19/12) ; audits des vagues pour pt, pl et ru : axe public 26/26, invité dynamique 2/2 et staff 91/91 routes sans violation, cibles 0 < 44 px et 0 débordement sur 13 routes par locale (`.artifacts/ergonomie-vagues-20261219/audits/`).
- [x] T088 Mettre à jour la doc et le sélecteur (ordre d'affichage, badge de couverture) — preuve 2026-12-19 : sélecteur staff à 18 locales (`hote/+layout.svelte:157-158`, `presta/+layout.svelte:104-106`) alimenté par `data.languesStaff` (ordre du registre `src/domain/langue.ts`, nom natif, badge `· N %` affiché seulement si `couverture < 100`) ; documentation à jour : `docs/20-architecture-v2.md:53-75` (registre unique, fusion par clé, badge sous 100 %, contrôles), `docs/runbooks/runbook-i18n-langue.md` (ordre du sélecteur, surfaces, badge, recette, retour arrière ; compteur `i18n:etat` corrigé à 5 293 clés) et `v2/docs/i18n-ajouter-une-langue.md` (couverture réelle, CSV de relecture, publication) ; `scripts/test-docs.ps1` 19/19.

## Phase 7 — Vague 2 (zh-CN, ja, ar)

- [~] T090 [P] Traduire `zh-CN` invité + staff ; ponctuation et segmentation — preuve 2026-12-18 : `zh-CN` invité + staff complets (`i18n:parite`, `i18n:etat` 100 %) ; relecture native non faite.
- [~] T091 [P] Traduire `ja` invité + staff ; longueurs et formules de politesse — preuve 2026-12-18 : `ja` invité + staff complets (`i18n:parite`, `i18n:etat` 100 %) ; relecture native non faite.
- [~] T092 [P] Traduire `ar` invité + staff ; sens de lecture et chiffres — preuve 2026-12-18 : `ar` invité + staff complets (`i18n:parite`, `i18n:etat` 100 %) ; relecture native non faite.
- [x] T093 Ajouter `zh-CN`, `ja`, `ar` au registre (vague 2, `dir: rtl` pour `ar`) — preuve 2026-12-18 : `zh-CN`, `ja`, `ar` dans le registre `src/domain/langue.ts` (`dir: rtl` pour `ar`) ; `npm run i18n:etat` 18/18.
- [x] T094 Charger les polices nécessaires (arabe, chinois, japonais) sans bloquer le rendu — preuve 2026-12-19 : décision `docs/decisions/ADR-10-polices-internationales.md` — côté web, aucune police dédiée ar/zh/ja n'est téléchargée : pile système (`src/domain/apparence/registre.ts:3-4`) et pile système explicite pour les noms natifs du sélecteur (`src/app.css:1173-1179`) ; Inter Variable / Fraunces auto-hébergées (`+layout.svelte:2-3`) avec `font-display: swap` et repli métrique « Inter repli » (`app.css:1-27`) ; PDF guide : Noto embarqué en sous-ensemble (`polices-pdf.ts:56-69`, `NotoSansCJKsc-Regular.otf` pour `zh-CN`/`ja`, `NotoSans-Regular.ttf` sinon ; `ar`/`ur`/`hi`/`bn` refusés proprement, `PolicePdfIndisponible`) ; captures vagues 12 locales dont `ar`, `zh-CN`, `ja` : 312 captures, 0 anomalie, 0 débordement ; T065 78 captures 0 débordement ; budget JS inchangé (201 fichiers / 1 683,3 Ko, médiane staff 72,3 Ko gzip).
- [x] T095 Tests RTL invité : `/voyageur?lang=ar`, `/reserver?lang=ar`, `/aide?lang=ar` — preuve 2026-12-19 : e2e ciblé RTL `.artifacts/e2e-rtl-20261219-1750.log` (fin 17:44:35, `.exit` = exit 0, 28 passed en 36,8 s) : `public.spec.ts:117` « aide, réservation et espace voyageur en arabe : sens de lecture droite à gauche » (js et sans-js) + pages en arabe de `public.spec.ts` (légales, développeurs, design) ; `i18n-parcours.spec.ts` (incident `/voyageur?lang=ar`, `dir=rtl`, final9 vert) ; T066 `resultats.txt` vérifie `<html lang="ar" dir="rtl">` sur `/`, `/reserver`, `/voyageur`, `/guide/<token>`, `/avis/<token>` (et idem `ur`), axe public `ar` 26/26 routes 0 violation ; `/aide?lang=ar` : capture recette vagues `ar` `lang=ar dir=rtl overflow=0` et cible `[OK] /aide?lang=ar — cibles < 44 px : 0 · débordement : 0 px` ; `.artifacts/ergonomie-t066-20261219/`, `.artifacts/ergonomie-vagues-20261219/`.
- [x] T096 Tests RTL staff : `/hote?lang=ar`, `/hote/planning?lang=ar`, tableaux et factures — preuve 2026-12-19 : e2e `e2e/i18n-rtl-staff.spec.ts` « staff en arabe : sens de lecture droite à gauche sur l'accueil, le planning et les factures » vert js et sans-js dans `.artifacts/e2e-rtl-20261219-1750.log` (fin 17:44:35, `.exit` = exit 0, 28 passed, 36,8 s) ; T066 axe staff `ar` 91/91 routes 0 violation (dont `/hote`, `/hote/planning`, `/hote/factures`, `/hote/menage`, `/hote/messages/fils`) ; captures recette vagues `ar` des 5 écrans staff × 2 viewports : `lang=ar dir=rtl overflow=0`, 0 anomalie ; cibles staff `ar` 5 routes 0 < 44 px, 0 débordement ; `.artifacts/ergonomie-t066-20261219/axe-staff-ar.json`, `.artifacts/ergonomie-vagues-20261219/rapport-vagues.json`.
- [x] T097 Captures et audit a11y des 3 langues, sur les 2 surfaces — preuve 2026-12-19 : pt, pl, ru (vague 1) — 3 locales × 13 écrans (8 invité + 5 staff) × 2 viewports = 78 captures, 0 anomalie, 0 débordement ; audits axe par locale : public 26/26, invité dynamique 2/2, staff 91/91 routes, 0 violation (119 contrôles par locale, 357 au total) ; cibles 390 px : 8 routes publiques + 5 routes staff par locale, 0 cible < 44 px, 0 débordement ; `.artifacts/ergonomie-vagues-20261219/rapport-vagues.json` et `audits/axe-*-{pt,pl,ru}.json`, `audits/cibles-*-{pt,pl,ru}.json`.
- [x] T098 `i18n:etat`, `check`, `test`, `build` — preuve 2026-12-18 : `npm run i18n:etat` 100 % (18/18), `npm run check` (0 erreur src), `npm test` (4 794 passés / 5 ignorés), `npm run build` verts.

## Phase 8 — Vague 3 (uk, ro)

- [~] T100 [P] Traduire `uk` invité + staff, relecture native, pluriels — preuve 2026-12-18 : `uk` invité + staff complets (`i18n:parite`, `i18n:etat` 100 %) ; relecture native non faite.
- [~] T101 [P] Traduire `ro` invité + staff, relecture native, pluriels — preuve 2026-12-18 : `ro` invité + staff complets (`i18n:parite`, `i18n:etat` 100 %) ; relecture native non faite.
- [x] T102 Ajouter les locales au registre (vague 3) — preuve 2026-12-18 : `uk`, `ro` dans le registre `src/domain/langue.ts` ; `npm run i18n:etat` 18/18 à 4 913/4 913 clés.
- [x] T103 Recette visuelle des 2 surfaces et `i18n:etat` — preuve 2026-12-19 : uk, ro (vague 3) — 2 locales × 13 écrans × 2 viewports = 52 captures, 0 anomalie, 0 débordement ; audits axe : public 26/26, invité dynamique 2/2, staff 91/91 routes, 0 violation (238 contrôles) ; cibles : 13 routes par locale, 0 cible < 44 px, 0 débordement ; `npm run i18n:etat` 18/18 à 5 293/5 293 clés (dont uk et ro, 17:45, `.artifacts/i18n-etat-20261219-1745.log`) ; `.artifacts/ergonomie-vagues-20261219/rapport-vagues.json`.

## Phase 9 — Vague 4 conditionnelle (hi, bn, id, ur)

- [~] T110 Vérifier la porte de décision : volume ≥ 0,5 % ou segment cible documenté — preuve 2026-12-19 : grille et outil livrés (`evaluerPorteVague4`, seuil 0,5 %, sources réservations/nationalités/cookie/Accept-Language, verdict indéterminé sans donnée) et testés (24 tests) ; exécutions locales non probantes (base de recette : 4 locales « en dessous » ; fixture journaux : `hi` au-dessus, 3 indéterminés). Reste : mesure sur données de production et, à défaut de volume, documenter un segment cible.
- [~] T111 [P] Traduire `hi` invité + staff — preuve 2026-12-18 : `hi` invité + staff complets (`i18n:parite`, `i18n:etat` 100 %) ; relecture native non faite.
- [~] T112 [P] Traduire `bn` invité + staff — preuve 2026-12-18 : `bn` invité + staff complets (`i18n:parite`, `i18n:etat` 100 %) ; relecture native non faite.
- [~] T113 [P] Traduire `id` invité + staff — preuve 2026-12-18 : `id` invité + staff complets (`i18n:parite`, `i18n:etat` 100 %) ; relecture native non faite.
- [~] T114 [P] Traduire `ur` invité + staff (RTL) — preuve 2026-12-18 : `ur` invité + staff complets (`i18n:parite`, `i18n:etat` 100 %) ; relecture native non faite.
- [x] T115 Ajouter les locales au registre (vague 4) — preuve 2026-12-18 : `hi`, `bn`, `id`, `ur` dans le registre `src/domain/langue.ts` (`ur` en `rtl`) ; `npm run i18n:etat` 18/18.
- [x] T116 Recette des 2 surfaces, RTL `ur`, audit, `i18n:etat` — preuve 2026-12-19 : `ur` (vague 4) — 26 captures (13 écrans × 2 viewports), 0 anomalie, `lang="ur"` et `dir="rtl"` sur les 26 captures (invité et staff), 0 débordement ; audits axe : public 26/26, invité dynamique 2/2, staff 91/91 routes, 0 violation (119 contrôles, dont `/hote/rapports` ciblé 1/1) ; cibles : 8 routes publiques + 5 routes staff, 0 cible < 44 px, 0 débordement ; `npm run i18n:etat` 18/18 à 5 293/5 293 clés (17:45, `.artifacts/i18n-etat-20261219-1745.log`) ; `.artifacts/ergonomie-vagues-20261219/rapport-vagues.json` et `audits/`.

## Phase 10 — Transactionnel et contenu

- [x] T120 Localiser tous les e-mails et SMS voyageur (réservation, rappel, départ, incident, avis) — preuve 2026-12-18 : `npm run i18n:emails` OK 18 locales (e-mails réservation, avis, facture, relevé, lien magique) ; `tests/lib/i18n-emails.test.ts` vert.
- [x] T121 Vérifier les liens signés : la langue est conservée dans l'URL et le cookie — preuve 2026-12-18 : `tests/lib/i18n-voyageur-token.test.ts` vert ; les routes signées conservent `?lang=` (liens générés avec `lang`).
- [~] T122 Guide voyageur : contenus par langue, repli sur la langue par défaut du guide — preuve 2026-12-18 : résolution du contenu du guide par langue du visiteur, repli langue du logement puis français (domaine) ; rédaction éditoriale multilingue non faite.
- [x] T123 Pages de site : `PageSite.langues` accepte les nouveaux codes, éditeur et rendu — preuve 2026-12-18 : `PageSite.langues` typé `LanguePublique` (`src/domain/page-publique.ts:44,94,162`) et validé sur les codes du registre ; `tests/lib/i18n-site.test.ts` vert.
- [~] T124 Annonces : mentions et descriptions par langue si le modèle le permet — preuve 2026-12-18 : le schéma (`src/infrastructure/db/schema.ts`) ne porte aucune colonne langue sur les annonces (`annonces_conformite`, `import_annonces`) : la condition « si le modèle le permet » n'est pas remplie, mentions et descriptions restent mono-langue.
- [x] T125 Tests de bout en bout : réservation `de`, guide `ja`, incident `ar`, e-mail `pt` — preuve 2026-12-18 (23:48) : spec dédiée `v2/e2e/i18n-parcours.spec.ts` (4 tests × projets `js` et `sans-js` = 8/8 passés, 10,9 s, exit 0) sur snapshot `build-e2e-20261218h`, port 4199, sans `ORIGIN` : réservation `de` (« Anfrage erfasst », `reservations.langue='de'`, statut non confirmé), guide `ja` (`html[lang=ja]`, « おすすめスポット », message hôte confirmé), incident `ar` (`html[lang=ar][dir=rtl]`, formulaire `#formulaire-incident`, ligne `incidents` en base), e-mail `pt` via cron `api/cron/demandes-avis` J+7 (`rappel_envoye_le` posé, Mailpit sujet « A sua estadia: uma opinião ajuda-nos muito », lien `/avis/…?lang=pt`) ; log `.artifacts/e2e-t125-20261218.log`, lanceur `.artifacts/e2e-t125-20261218.ps1` ; confirmé dans le run complet **final9** du 19/12 (snapshot `build-e2e-20261219a`, port 4199, 326 tests, 318 réussis, 8 ignorés, exit 0, 52,9 min, 00:12:10 → 01:05:04 ; 8 tests `i18n-parcours` verts : js 79-82, sans-js 242-245 ; `.artifacts/e2e-final9-20261219.log`).

## Phase 11 — QA et gouvernance

- [x] T130 Pseudo-locale `en-XA` disponible en dev, captures des débordements — preuve 2026-12-19 : pseudo-locale active en DEV (`tests/lib/i18n-pseudo-locale.test.ts` vert) et captures T065 `rapport-final.json` : 26 captures `en-XA` (13 écrans × 2 viewports) sur 78, 0 anomalie, 0 erreur, débordement max 0 px (`overflowPx > 0` : 0 capture) ; le débordement de la rallonge `·` en `en-XA` (40/117/273 px sur tarifs/aide/légales mobile) relevé en passe `reference` est corrigé par découpe en groupes de 6 ; `.artifacts/ergonomie-t065-20261219/rapport-final.json` (T065 `[x]`).
- [x] T131 Test CI : aucune valeur vide, aucune clé brute affichée, aucune fuite de français — preuve 2026-12-19 : `tests/i18n-fuites.test.ts` (3 tests : aucune valeur vide + même forme que le français sur 18 locales × 2 surfaces ; aucune clé brute en libellé ; aucune chaîne française ≥ 40 caractères non traduite hors liste blanche) ; exécuté en CI par `npm run test:coverage` (`.github/workflows/v2-ci.yml:119,216`) aux côtés de `i18n:parite`, `i18n:etat`, `i18n:emails`, `i18n:placeholders` (:109-112) ; vert localement dans le run ciblé 6 fichiers / 75 tests, exit 0 (`.artifacts/vitest-i18n-solde-20261219.log`).
- [x] T132 `npm run i18n:etat` : rapport clés/locale, manquantes, obsolètes, fonctions restantes — preuve 2026-12-18 (repassée 11:40) : `npm run i18n:etat` : 18/18 locales à 5 105/5 105 clés (0 manquante, 0 obsolète, 0 fonction).
- [x] T133 Export/import CSV des chaînes pour relecture prestataire — preuve 2026-12-18 : `scripts/i18n-export-csv.ts` et `scripts/i18n-import-csv.ts` (`npm run i18n:export` / `i18n:import`) présents ; `npm run i18n:export en` exécuté le 2026-12-18 (invité 1 242 clés, staff 4 913 clés, fichiers écrits dans `exports/i18n/`).
- [x] T134 Runbook : ajouter une langue en 5 étapes, publier une vague, revenir en arrière — preuve 2026-12-18 : `docs/runbooks/runbook-i18n-langue.md` (ajout d'une langue en 5 étapes, publication d'une vague, retour arrière, relecture native) référencé dans `docs/72-runbooks.md`.
- [x] T135 Mettre à jour `docs/INDEX.md` (Spec Kit) et `docs/20-architecture-v2.md` — preuve 2026-12-18 : `docs/INDEX.md` (specs 007 à 011 ajoutées au tableau Spec Kit) et `docs/20-architecture-v2.md` (composant i18n + section « Internationalisation (i18n) », daté 2026-12-18).
- [x] T136 Clôture : métriques de `spec.md`, rétrospective, dette restante - preuve 2026-12-18 : `specs/010-i18n-multilingue/cloture-2026-12-18.md` (18/18 locales ; 1 186 clés invité × 18 et 5 105 clés staff × 18 ; 0 fonction, 0 `fr-FR` en dur dans `src/routes`, 0 utilitaire directionnel, budget JS vert à 1 681,8 Ko / 87,2 Ko bruts ; rétrospective et dette : 12 tâches ouvertes + 4 dettes découvertes dont slices `accueil-navigation` à 1 714 lignes et 156 littéraux accentués résiduels hors lot 6a) ; preuves du jour : `i18n:etat` 18/18 à 5 105/5 105, `typecheck` 0/0, `npm test` 685 fichiers / 4 802 réussis, `build` vert, `audit:js` vert, docs 19/19, e2e complet 310 réussis / 8 ignorés / 0 échec (exit 0).

## Dépendances

```text
P0 → P1 → P2 → P3 → P4 → P5 → P6 → P7 → P8 → P9 → P10 → P11
                  └→ P4 (peut démarrer dès P2 terminé)
P6, P7, P8 : traduction en parallèle, publication séquentielle
P9 : bloquée par la porte de décision T110
```

## Definition of Done

- Une langue **invitée** est « publiée » quand : catalogue complet (0 clé
  manquante), relecture native, 8 écrans critiques capturés, `i18n:etat` vert,
  audit a11y vert, `check`/`test`/`build` verts.
- Une langue **staff** est « servie » quand : sélectionnable, repli par clé
  opérationnel, badge de couverture affiché, aucun écran cassé. Elle est
  « complète » quand la couverture atteint 100 % et que l'audit
  `audit:a11y:staff` est vert.
- Un écran est « migré » quand : aucun import de dictionnaire, `t` vient de
  `data`, snapshot HTML identique à iso-contenu, aucune fonction restante.
- Le chantier est « terminé » quand : 18 locales publiées sur les 2 surfaces
  (ou 14 si la vague 4 est refusée par les données), les 18 catalogues staff
  complets, 0 `fr-FR` en dur, 0 utilitaire physique, e-mails localisés, SEO
  complet.
