# LCD v2 — SvelteKit 3, HTML-first

```text
Statut : ACTIF
Propriétaire : équipe produit
Dernière vérification : 2026-11-20
Remplace / remplacé par : web/ (V1, gelée)
Source de vérité : v2/src, v2/package.json
```

Application de conciergerie locative saisonnière. La v2 est une bascule **dans
ce dossier** (pas de v3) : SvelteKit 3 + Svelte 5 + Vite 8 + Tailwind CSS 4,
rendue par `@sveltejs/adapter-node`, avec PostgreSQL, Drizzle, Better Auth,
SMTP et PDF.

## Démarrer

```bash
npm ci
cp .env.example .env.local
docker compose -f compose.dev.yml up -d   # Postgres + S3Mock + Mailpit
npm run db:migrate
npm run db:seed
npm run db:seed-demo                          # optionnel : 3 logements de démo
npm run dev                                # http://localhost:5173
```

Comptes de développement (à changer avant tout déploiement) :

| Email | Mot de passe | Rôle |
|---|---|---|
| `admin@lcd.test` | `ChangeMe-2026!` | `super_admin` (promu au seed) |
| `presta@lcd.test` | `ChangeMe-2026!` | `presta` |
| `proprio@lcd.test` | `ChangeMe-2026!` | `proprietaire` |
| `commercial@lcd.test` | `ChangeMe-2026!` | `commercial` |

Un compte super-admin dédié peut être créé avec
`SEED_SUPER_ADMIN_EMAIL` / `SEED_SUPER_ADMIN_PASSWORD`. Le seed est idempotent.

## Vérifier

```bash
npm run check       # svelte-check + sync
npm test            # Vitest (domaine, application, infrastructure)
npm run test:coverage   # Vitest + couverture, seuil 100 % (domain + application)
npm run build
npm run test:e2e    # Playwright (serveur lancé automatiquement)
```

En CI, le build précède toujours les tests (la garde de budget JS lit
`build/client`) et la couverture est mesurée avec un seuil de 100 % sur
`src/domain` + `src/application` (SC-013). Une recette complète — migrations,
rôles, seeds, build, suite e2e — rejoue quotidiennement la chaîne de release
sur la branche principale (`v2-recette-quotidienne.yml`, 04:00 UTC, aussi
déclenchable manuellement).

Les mises à jour de dépendances sont proposées automatiquement par Dependabot
(`.github/dependabot.yml`, hebdomadaire sur `v2`, mineures et correctifs
groupés) : chaque proposition touche `v2/**` ou `.github/workflows/**`, donc
`v2-ci` la prouve avant toute fusion (FR-011, SC-014). Les alertes de
vulnérabilité et les correctifs de sécurité Dependabot sont activés sur le
dépôt.

Les tests E2E couvrent les parcours publics, la connexion, l’apparence
(brouillon, aperçu signé, publication, retour arrière), le chargement de toutes
les routes staff et publiques avec et sans JavaScript, et la dégradation sans
JavaScript (`javaScriptEnabled: false`).

Sur une base locale migrée et seedée, `npm run db:test-ics` vérifie la chaîne
ICS réelle (création, déplacement, suppression, blocage, conflit, 304,
historique, bail distribué) dans un tenant jetable supprimé à la fin. `db:test-migrations` et
`db:test-rls` valident les migrations et l’isolation tenant.

### Qualité et rituel mensuel

Audits ergonomie, accessibilité et performance (plans 004 et 009). Lancer
depuis `v2/`, serveur de prévisualisation démarré sur
`http://127.0.0.1:4173` (ou `BASE_URL`).

```bash
npm run audit:a11y:public      # axe-core, routes publiques, gate
npm run audit:a11y:staff       # axe-core, routes staff (session requise)
npm run audit:cibles           # cibles 44 px, débordement 320 px
npm run audit:js               # budget JS du build (total et plus gros chunk)
npm run audit:ergonomie        # audit 320 px + rapport agrégé
npm run audit:ergonomie:ecrire -- --sans-audit   # rapport seul
npm run audit:ergonomie:verifier                 # gate, sort 1 si régression
npx vitest run tests/ergonomie/      # contrastes des 6 thèmes, mesure, primitives
```

Les scripts utilisent le navigateur système (`msedge` sur Windows) quand le
Chromium fourni par Playwright n’est pas installé ; `PLAYWRIGHT_CHANNEL`
surcharge ce choix, et `CI=true` laisse Playwright choisir son navigateur.

Variables utiles : `BASE_URL`, `AUDIT_PAGES`, `AUDIT_OUT`, `AUDIT_SEUIL_PX`,
`AUDIT_STORAGE`, `AUDIT_HEADERS`, `AUDIT_OUT_NAME`, `ERGONOMIE_P1`,
`ERGONOMIE_VERIFIER=1`, `BUDGET_JS_TOTAL_KO`, `BUDGET_JS_CHUNK_KO`.

Rapports produits :

- `v2/.artifacts/ergonomie/rapport-ergonomie.md` et `.json` (avant/après) ;
- `v2/.artifacts/ergonomie/contrastes.json` (six thèmes, clair et sombre) ;
- `specs/004-ergonomie-experience-client/baseline/rapport-agrege.md`.

Lighthouse n’est **pas ajouté aux dépendances** du projet : il est mesuré par
`npx lighthouse` (13.7.0). Dernière mesure desktop le 2026-12-06 sur le build de
production : 99 performance, 100 accessibilité, bonnes pratiques et SEO ;
LCP 1,0 s, TBT 0 ms, CLS 0,002. La mesure mobile du 2026-11-13 donnait 100
partout sauf `/reserver` (93–95 selon la passe, LCP simulé 3,12 s, CLS 0,03).
La CI `.github/workflows/qualite-ergonomie.yml` exécute axe, les cibles 320 px
et le gate de non-régression, avec Lighthouse en `continue-on-error`.

Le rituel de revue mensuelle (45 min : mesures, décisions, trois corrections
maximum) est décrit dans
[`specs/004-ergonomie-experience-client/quickstart.md`](../specs/004-ergonomie-experience-client/quickstart.md)
section 9 « Rituel de revue mensuelle ».

## Apparence globale

Un seul thème publié pour tout le site, choisi exclusivement par un
super-admin dans `/supervision/apparence` :

- 6 thèmes (`sejour`, `ocean`, `sable`, `nuit`, `foret`, `ardoise`), clair et
  sombre, typographie, rayons, ombres, densité et variantes de navigation ;
- un brouillon et une version publiée au maximum, garantis par index partiels ;
- aperçu réservé au super-admin via cookie HMAC signé (30 min, lié au compte) ;
- publication, historique et retour arrière versionnés, avec audit ;
- couleurs vérifiées AA (4,5:1) par les tests ;
- publication bloquée si un contraste descend sous 4,5:1 ou si une cible
  tactile descend sous 44 px (`src/lib/theme/validation.ts`, message
  actionnable dans `/supervision/apparence`) ;
- aperçu des composants critiques (boutons, champs, alertes, badges, tableau,
  liens) en clair et en sombre, thème par thème :
  `/supervision/apparence/apercu-composants` ;
- les e-mails et les PDF reprennent l’accent et l’identité publiés.

### Procédure de publication d’un thème

1. `/supervision/apparence` → choisir un thème et un accent, puis
   « Enregistrer le brouillon ».
2. « Aperçu des composants » : vérifier boutons, champs, alertes, badges,
   tableau et liens en clair **et** en sombre (mode 44 px, contrastes).
3. « Prévisualiser » : le brouillon est appliqué au site pour le seul
   super-admin (cookie HMAC signé, 30 min).
4. « Publier » : la publication est refusée avec le détail des blocages si un
   contraste est sous 4,5:1 ou si la hauteur de contrôle est sous 44 px.
   Corriger le thème dans `src/domain/apparence/registre.ts`, réenregistrer le
   brouillon, puis republier.
5. Chaque publication est versionnée et réversible : « Revenir » republie une
   version antérieure, avec audit à chaque étape.

Le catalogue visuel de référence reste `/design`, qui documente les mêmes
primitives et sert de vitrine publique.

Le thème est résolu côté serveur dans `src/routes/+layout.svelte` : aucune
requête client, aucun flash, aucun JavaScript requis.

## Structure

```text
src/routes/            pages et endpoints SvelteKit
src/domain/            domaine pur (aucun framework)
src/application/       cas d’usage + ports
src/infrastructure/    adapters Drizzle, SMTP, PDF, Stripe, S3
src/lib/server/        auth, session, cookies, apparence
src/lib/components/    composants Svelte partagés
drizzle/               migrations SQL (immuables après application)
tests/                 Vitest
e2e/                   Playwright
static/                assets PWA, service worker, icônes
```

L’ancienne UI Next.js (`src/app/`, `src/components/*.tsx`) est conservée comme
référence de parité, exclue du build et de `svelte-check`. Elle ne doit pas être
importée.

## Règles

- HTML-first : les pages publiques et voyageur fonctionnent sans JavaScript ;
  les mutations passent par des actions serveur ou des endpoints natifs.
- Thème unique global : jamais de préférence par utilisateur, jamais côté client.
- `tenant_id` vient toujours de la session ; `withTenant()` pour les tables
  métier.
- Toute écriture rejouable porte une `ref` stable.
- Pas de secret dans Git ; `BETTER_AUTH_SECRET` ≥ 32 caractères en production.
- Photos de démonstration : `static/photos/` (Unsplash, voir
  `static/photos/ATTRIBUTION.md`). À remplacer par les photos des biens avant
  production.
- Budget JS : voyageur < 50 Ko gzip, staff < 200 Ko. Mesure locale :
  `/`, `/login`, `/reserver` et `/voyageur` chargent **0,1 Ko** de JavaScript
  applicatif (hors service worker), grâce à `csr = false`.

## Mode maintenance global

`/supervision/maintenance` suspend le site proprement, sans redéploiement :
activation en deux étapes (message optionnel + confirmation), désactivation en
un geste, audit des deux transitions. Les visiteurs reçoivent une page dédiée
en **503** (thème publié, cinq langues, sans JavaScript) ; `/api/*` répond un
**503 JSON**. Restent joignables : la supervision et la connexion (le
super-admin n'est jamais suspendu), les sondes (`/api/health`, `/api/ready`,
`/api/metrics`), la résolution de domaine, les tâches planifiées et les
webhooks entrants — aucune sauvegarde ni donnée n'est perdue pendant la
suspension. L'état vit dans `parametres_site` (clé `maintenance`) : en cas de
doute, la retirer rouvre le site.

## Channel manager

`/hote/planning/canaux` centralise les plateformes d’un logement : une fiche par
annonce, un flux iCal d’import facultatif, un calendrier d’export signé et un
buffer de ménage de 0 à 7 jours. Le catalogue couvre Airbnb, Booking, Abritel,
Agoda, Trip.com, Gîtes de France, Clévacances, Leboncoin, Pitchup, Hipcamp et un
canal générique.

Le détail du périmètre, des limites et de l’exploitation est dans
[CHANNEL-MANAGER.md](./CHANNEL-MANAGER.md). Le socle iCal reste le filet de
sécurité. Un registre de cinq fournisseurs API optionnels — Beds24, Channex,
Smoobu, Host Port et Nobeds — est activable uniquement par le super-admin dans
`/supervision/fournisseurs`, puis affecté logement par logement. Voir
[FOURNISSEURS-CHANNEL-MANAGER.md](./FOURNISSEURS-CHANNEL-MANAGER.md). Les API
natives Airbnb/Booking/Expedia ne sont jamais appelées hors fournisseur certifié.
Le mode « direct certifié » et le mode « via fournisseur », leurs garde-fous et
les preuves attendues sont décrits dans
[distribution-directe.md](./docs/distribution-directe.md).
Dans **Hôte → Prix**, un prix peut être saisi à la journée ou appliqué sur une
plage (366 jours maximum) avec filtre par jour de semaine ; les plans tarifaires
permettent plusieurs prix et règles par logement. Les **saisons** remplacent le
prix de base sur une période (priorité, puis logement avant global), les
**règles last-minute** appliquent une remise aux nuits futures dans leur
fenêtre, les **gap nights** bradent une nuit libre isolée entre deux séjours et
les **remises long séjour** s'appliquent à partir d'un palier de nuits ; un
**plancher** par logement borne toutes ces remises. Une **règle de prix par
canal** (ajustement en % ou prix fixe) est appliquée au rate plan dont
`external_listing_id` correspond à l'identifiant externe (`externalRatePlanId`)
poussé au fournisseur. Ordre de calcul : prix de base → saison → règle de canal
→ last-minute → gap night → remise long séjour → plancher. La réservation
directe refuse les nuits en stop-sell, les arrivées/départs interdits et les
séjours hors durée minimale ou maximale. Chaque logement peut porter une
**capacité maximale** (1 à 20 voyageurs, vide pour les anciens logements) :
au-delà, la réservation directe est refusée et le site affiche la limite. Le
devis détaille le supplément par personne au-delà des occupants inclus.

## Widget de réservation

Un site externe intègre la réservation avec une seule balise : `static/widget.js`
insère une iframe `/api/widget` sans écrire dans la page hôte. Attributs :
`data-tenant` (obligatoire), `data-theme` (`clair`, `sombre`, `auto`),
`data-hauteur`, `data-titre`. Les paramètres `utm_source`, `utm_medium`,
`utm_campaign` et `code` de la page sont transmis à la réservation. Le widget
répond 404 si le module « Site et paiement » de l'espace est fermé. Exemple :

```html
<script src="https://votre-domaine.fr/widget.js"
        data-tenant="lcd"
        data-theme="auto"
        data-hauteur="720"></script>
```

## Paiement et caution

Chaque logement porte un `mode_reservation` : `instant` (défaut des nouveaux
logements) ou `demande` (défaut de l'existant). En instantané, `/reserver`
appelle `ReserverDirect` : la réservation est créée `confirmee`, la taxe et la
remise sont calculées, puis un échéancier acompte/solde est enregistré. En
demande, la réservation reste `brouillon` jusqu'à l'acceptation de l'hôte.

Le paiement d'une échéance passe par `/reserver/[ref]/checkout` (Stripe
Checkout). Le webhook `/api/stripe/webhook` marque l'échéance payée de façon
idempotente.

La caution par empreinte est gérée dans `/hote/cautions` : prise d'empreinte
via Stripe Checkout en capture manuelle (`payment_intent_data[capture_method]
=manual`), capture partielle ou totale, libération et renouvellement. Le
webhook traite aussi `payment_intent.amount_capturable_updated`, `succeeded`
et `canceled`. Une capture au-dessus de
`SEUIL_VALIDATION_CAUTION_CENTIMES` passe par la validation à quatre yeux.

Le remboursement se fait depuis la facture (`?/rembourser`, ou
`POST /hote/factures/[id]/rembourser`). La ligne créée porte
`type=remboursement`, `rembourse_de` et `motif` ; elle réduit le reste dû et
produit l'écriture inverse dans l'export comptable. Un paiement carte lié à
Stripe est remboursé par l'API (session `cs_` résolue en PaymentIntent) ; les
autres modes sont constatés. Un remboursement crypto reste manuel.

**Multi-PSP** : `PSP_ACTIFS` (ex. `stripe,btcpay`) choisit les prestataires
proposés. `stripe` est le défaut ; `btcpay` ajoute le paiement crypto
(BTC, Lightning, ETH, USDT, USDC, EURC) via une facture BTCPay en EUR et un
webhook signé. Stancer et Mollie sont déclarés dans le registre mais pas
implémentés.

Variables : `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`. Sans clé, les écrans
affichent « paiement indisponible » et n'effectuent aucun débit.
Côté crypto : `BTCPAY_URL`, `BTCPAY_STORE_ID`, `BTCPAY_API_KEY`,
`BTCPAY_WEBHOOK_SECRET` (détail dans `docs/ops/CRYPTO-COMPTA.md`).

**Relances d'échéances** : le cron `relances-sejour` envoie aux cadences
J-30, J-7, J-1, jour même, puis J+1, J+7, J+15 et J+30 — pas un email par
jour pour une échéance impayée. `?simulation=1` liste sans envoyer.

**Notifications push** : `/hote/installation` propose l'abonnement de
l'appareil. Les clés se génèrent avec `npx web-push generate-vapid-keys` et se
placent dans `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Sans
elles, l'abonnement est désactivé proprement (503 côté API) et une
notification locale de confirmation reste possible. Le cron `push` envoie un
résumé quotidien par appareil (messages non lus, arrivées, départs) et supprime
les abonnements expirés (404/410).

## Déploiement

Le conteneur de production exécute `node build` derrière Caddy. Caddy transmet
`X-Forwarded-Proto` et `X-Forwarded-Host` ; le `Dockerfile` active
`PROTOCOL_HEADER=x-forwarded-proto` et `HOST_HEADER=x-forwarded-host` pour que
SvelteKit calcule la bonne origine et accepte les formulaires natifs. Sans ces
en-têtes, les POST sont refusés comme « cross-site » (403). Attention, `ORIGIN`
n'est **pas** lu à l'exécution : sa valeur est figée dans `build/adapter-node.js`
au moment du `npm run build` (`export const origin = …`), donc servir
`node build` directement en HTTP sans en-têtes de proxy casse la connexion même
si `ORIGIN` est exportée dans l'environnement du serveur (vérifié le
2026-11-13).

## API et exploitation

- `GET /api/health` (liveness) et `GET /api/ready` (DB, schéma, RLS).
- `POST /api/cron/{memoire,purge-police,relances,sync-ota,sync-fournisseurs,webhooks,messages-auto,pricing}`
  protégés par `Authorization: Bearer $CRON_SECRET`. Envoyer
  `Content-Type: application/json`, sinon la protection CSRF répond `403` avant
  le contrôle du secret.
- `POST /api/fournisseurs/{code}/webhook` : webhooks fournisseurs, en
  `Content-Type: application/json`, signature ou secret partagé vérifié avant
  toute lecture.
- `GET /api/ics/sante` : état agrégé des flux ICS (même secret).
- **Synchronisation ICS** : sur un serveur persistant, `ICS_SCHEDULER_ENABLED=true`
  démarre le planificateur in-process (toutes les 5 min, verrou en base). Sur
  Netlify/Vercel, laisser `false` et appeler `/api/cron/sync-ota?force=1` par un
  cron externe. Chaque flux utilise ETag/304 et une empreinte SHA-256 : un
  contenu identique n’est pas réimporté. Backoff progressif, confirmation avant
  suppression d’un calendrier vide et historique `ics_sync_runs`.
- **Synchronisation fournisseurs** : `FOURNISSEUR_SYNC_ENABLED=true` démarre le
  planificateur, ou appeler `/api/cron/sync-fournisseurs` par un cron externe.
  Chaque logement affecté pousse son ARI, importe les réservations OTA et
  enregistre une empreinte pour éviter les pushs identiques. Un webhook signé
  déclenche la même synchronisation immédiatement.
- **Messages automatiques de séjour** : `MESSAGES_AUTO_ENABLED=true` autorise
  `/api/cron/messages-auto`, qui prépare les brouillons J-7, J-1, arrivée, départ
  et J+1. Rien n'est jamais envoyé automatiquement : un brouillon devient un
  envoi quand un humain le valide dans `/hote/messages/fils`. `?simulation=1`
  liste ce qui serait préparé sans rien écrire.
- **Recommandations de prix** : `PRICING_IMPORT_ENABLED=true` autorise
  `/api/cron/pricing`, qui importe 90 jours de recommandations (partenaire
  `PRICELABS_API_KEY` si la clé est présente, sinon calcul local à partir du
  catalogue et de l'occupation). Aucun prix n'est appliqué par ce cron : les
  recommandations attendent une décision sur `/hote/prix/recommandations`, où
  chaque jour affiche son écart, ses facteurs et sa confiance.
- **Guide voyageur et codes d'accès** : chaque section du guide (arrivée, WiFi,
  séjour, départ, urgence) se saisit par langue dans
  `/hote/logements/[id]/guide` et s'affiche sur le lien signé `/guide/[token]`
  (HMAC, 60 jours, vérifié avant toute lecture). Les codes d'accès sont générés
  depuis `/hote/logements/[id]/serrure` : `NUKI_API_TOKEN` pousse le code vers
  Nuki Web (`NUKI_API_BASE`), sinon un code manuel est affiché et reste
  révocable. Une serrure injoignable n'empêche jamais une arrivée.
- `POST /api/stripe/webhook` avec vérification de signature.
- Exports staff : `/api/exports/{reservations,factures,paiements,factur-x,audit,modele-rapprochement,tenant}`.
- Calendrier public signé : `/api/calendrier/[logementId]?t=…` (HMAC, lecture
  seule, `noindex`). Cette URL est l’abonnement global ; la page Channel manager
  génère aussi une URL par canal, avec buffer et sans écho de son propre flux.
  La rotation de `BETTER_AUTH_SECRET` invalide ces URLs : il faut alors
  recoller l’URL dans chaque OTA.

## Limites connues

- L’instance ne pousse pas d’écriture native aux OTA (API fermées) ; le socle
  iCal diffuse les indisponibilités avec la latence propre à chaque plateforme
  (souvent 1 à 3 h). Les connecteurs API certifiés (Beds24, Channex, Smoobu,
  Nobeds) peuvent pousser disponibilités et tarifs ; Beds24 et Channex poussent
  aussi les règles de séjour par date (dont le stop-sell), Smoobu les durées
  min/max. Host Port reste en lecture seule. Le cut-off est configurable par
  logement (0–365 jours) ; il ferme les dates proches dans l’ARI poussé et
  refuse les arrivées trop proches à la réservation directe. Le délai de
  préparation (0–7 jours) ferme les nuits après chaque départ et s’applique aux
  réservations directes. Plusieurs plans
  tarifaires par logement isolent leurs prix et règles ; un plan dérivé applique
  un ajustement aux prix de base et peut hériter des règles. Channex pousse
  chaque plan actif mappé à un `rate_plan_id`.
- Aucun encaissement de carte n’est réalisé par la plateforme ; les paiements
  et cautions sont suivis, pas débités.
- L’envoi d’e-mails dépend de la configuration SMTP et de `EMAIL_ENABLED`.
- La parité des écrans est assurée dans `src/routes/` ; l’ancienne UI Next reste
  conservée à titre de référence jusqu’à sa suppression.
