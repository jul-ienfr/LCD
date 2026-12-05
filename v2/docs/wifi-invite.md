# Wi-Fi invité — pilotage par la box opérateur

> Statut : branché le 2026-12-04. Port + domaine + adapters Freebox, Livebox,
> SFR et Bbox + use case + fabrique, testés en unitaire (100 % sur
> domaine/application) ; migration `0126` et action serveur `rotationWifi`
> ajoutées. **Pas encore testé sur une box réelle.**

## Principe

- **SSID stable** par logement (ex. `LCD-Guest-log1`), réglé une fois dans la
  box. Le QR code reste donc valable entre deux rotations.
- **Clé par séjour** : générée et posée sur la box, puis écrite dans
  `logements.wifi_password` ; le guide voyageur et `/voyageur` la lisent déjà.
- **Freebox** : clé temporaire native (`wifi/custom_key` : durée, quota
  d'appareils, `net_only`) — la box gère l'expiration.
- **Livebox** : pas d'expiration native ; LCD suit `expireLe` et coupe le
  réseau invité à la révocation.
- **SFR** : API neufbox (`auth.getToken`, `guest.setSsid`, `guest.setWpakey`,
  `guest.enable/disable`) ; pas d'expiration native, suivi LCD.
- **Bbox** (Bouygues) : API Bbox v1 (`/wireless/guest`, `/wireless/guestenable`)
  ; pas d'expiration native, suivi LCD.
- **Repli** : sans configuration ou box en panne, la clé déjà enregistrée est
  conservée ; une panne ne bloque jamais l'arrivée d'un voyageur.

## Configuration (secret, jamais en base ni commitée)

Variable `WIFI_BOX_CONFIG`, JSON indexé par logement :

```json
{
  "log1": {
    "operateur": "free",
    "baseUrl": "http://mafreebox.freebox.fr",
    "appId": "fr.lcd.log1",
    "appToken": "…",
    "ssidInvite": "LCD-Guest-log1"
  },
  "log2": {
    "operateur": "orange",
    "baseUrl": "http://192.168.1.1",
    "adminPassword": "…",
    "ssidInvite": "LCD-Guest-log2"
  },
  "log3": {
    "operateur": "sfr",
    "baseUrl": "http://192.168.1.1",
    "adminUser": "admin",
    "adminPassword": "…",
    "variante": "auto",
    "ssidInvite": "LCD-Guest-log3"
  },
  "log4": {
    "operateur": "bouygues",
    "baseUrl": "https://mabbox.bytel.fr",
    "adminPassword": "…",
    "ssidInvite": "LCD-Guest-log4"
  }
}
```

### Freebox

1. Freebox OS → Paramètres → Gestion des applications → Nouvelle application.
2. Autoriser l'accès WiFi ; récupérer `app_id` et `app_token`.
3. Renseigner `appId`, `appToken`, `baseUrl`, `ssidInvite`.
4. Version d'API : l'adapter lit `/api_version` et utilise
   `/api/v{version}` ; à défaut il essaie v8 puis v4. `apiVersion` force la
   version majeure, `apiBase` force l'URL complète.

### Livebox

Livebox 3 à 7 (Orange France) partagent le JSON-RPC `sah` sur `/ws` — c'est
la même famille d'API que couvre l'intégration Home Assistant `livebox`
(aiosysbus 1.2.4). Les différences sont des **capacités**, pas des protocoles :
services et noms d'interfaces varient selon le modèle. L'adapter :

- découvre l'interface invitée (`NeMo.Intf.guest`, puis `vap*guest*`) ;
- sonde `NMC.Guest.get` dans `estDisponible()` : si le service n'est pas
  exposé, la box est déclarée indisponible pour la rotation et la clé
  manuelle est conservée, au lieu d'échouer à l'arrivée ;
- écrit `SSID` + `Security.KeyPassPhrase` sur l'interface trouvée.

1. Définir un mot de passe d'administration dans l'interface de la box.
   **Changer le mot de passe d'usine** (les 8 premiers caractères de la clé
   Wi-Fi imprimée au dos sont connus de quiconque a vu la box).
2. Renseigner `adminPassword`, `baseUrl`, `ssidInvite`.

### SFR

Deux variantes de firmware, détectées automatiquement (`variante: "auto"`,
défaut) ou forcées (`"neufbox"` / `"nb6vac"`) :

1. **neufbox** (NB4/NB6 ADSL et une partie des NB6VAC) : API XML
   `/api/1.0/`, `auth.getToken` puis `guest.setSsid`, `guest.setWpakey`,
   `guest.enable`. Références : [sprat/neufbox-client](https://github.com/sprat/neufbox-client)
   (MIT), [hacf-fr/sfrbox-api](https://github.com/hacf-fr/sfrbox-api) (MIT).
2. **NB6VAC** (SFR Box 7 fibre, firmwares récents) : pas d'API JSON, que des
   formulaires HTML. Authentification par challenge (`POST /login`
   `action=challenge`, puis `method=passwd` avec le même hash HMAC), puis
   soumission de `/wifi/config` (`form_access_point_config`, champs `guest_*`)
   et `/wifi/security` (`form_wlan_guest_encryption`, `wlan_guest_wpakey`).
   Référence : [sfr-box-toolkit](https://github.com/Charles-HL/sfr-box-toolkit).

Renseigner `baseUrl` (IP de la box), `adminUser`, `adminPassword`,
`ssidInvite`. En mode `auto`, l'API neufbox est essayée d'abord ; si la box
répond du HTML ou refuse, l'adapter bascule sur les formulaires. Si un
firmware change encore les identifiants de formulaire, l'adapter se déclare
indisponible et la clé manuelle est conservée.

### Bbox (Bouygues Telecom)

Une seule famille d'API connue (`/api/v1`, du F@st 5330b aux Bbox récentes) :
la version ne change pas les chemins, mais deux choses varient selon le
firmware, et l'adapter les gère :

- **méthode de login** : `PUT /login` d'abord, puis `POST /login` si le
  firmware répond 404/405/501. Un 401 ou 429 n'est jamais rejoué (le
  verrouillage Bbox s'allonge à chaque échec) ;
- **réseau invité** : `GET /wireless/guest` est sondé dans
  `estDisponible()` ; un 404 (modèle/firmware sans Wi-Fi invité) déclenche le
  repli manuel.

1. Définir le mot de passe d'administration de la Bbox.
2. Renseigner `baseUrl` (`https://mabbox.bytel.fr` ou l'IP locale),
   `adminPassword`, `ssidInvite`.
3. L'adapter ouvre une session (`PUT /api/v1/login`), récupère un jeton court
   (`GET /api/v1/device/token`), puis écrit `passphrase`/`ssid` sur
   `/api/v1/wireless/guest` et active `/api/v1/wireless/guestenable`.
   Référence : [hadamrd/bbox-cli](https://github.com/hadamrd/bbox-cli) (API
   inversée, 2026-07-17), [bertrandmartel/bboxapi-router](https://github.com/bertrandmartel/bboxapi-router).
4. Un mot de passe erroné déclenche un verrouillage temporaire côté Bbox
   (HTTP 429, plusieurs minutes) : ne pas boucler sur les tentatives.

## Flux de rotation

1. Fiche logement → section « Clé WiFi du séjour » : choisir la date de fin
   de séjour, cliquer « Tourner la clé maintenant ».
2. L'action `rotationWifi` appelle `GererWifiInvite.executer({ … })`.
3. `statut: "rotation"` → écrit `wifi_ssid` / `wifi_password` +
   `wifi_invite_external_id` / `wifi_invite_expire_le`, journalise l'action
   (jamais la clé).
4. `statut: "conservee"` ou `"repli_manuel"` → rien n'est écrit ; un message
   l'indique dans la fiche.
5. Le QR/guide existant se régénère depuis `wifiSsid` / `wifiPassword`.

## Persistance

Les colonnes `logements.wifi_invite_external_id` et
`logements.wifi_invite_expire_le` sont ajoutées par la migration `0126`
(expand, nullable, sans backfill). Elles permettent de révoquer l'ancienne
clé et de ne pas recréer une clé encore valable.

## Réseau principal de la box

- Colonnes `logements.wifi_principal_ssid` / `wifi_principal_password`
  (migration `0127`), distinctes du Wi‑Fi invité. Jamais affichées au
  voyageur ; réservées au staff et à la gestion de la box.
- Fiche logement → section « Wi‑Fi principal de la box » :
  - « Enregistrer dans LCD » : stocke le SSID et la clé sans toucher la box ;
  - « Changer sur la box » : change SSID + clé sur la box, puis enregistre
    les valeurs appliquées. Si la box refuse, LCD n'est pas modifié.
- **Identifiants d'administration** : `WIFI_BOX_CONFIG` reste prioritaire ;
  à défaut, la Livebox utilise le mot de passe d'usine dérivé de la clé
  d'étiquette (8 premiers caractères), fourni par
  `wifi_principal_password`. Freebox exige toujours `appId`/`appToken`.
- Capacité `WifiPrincipalPort`, testée par `aWifiPrincipal()` : les quatre
  opérateurs l'implémentent désormais.
- Freebox : lecture/écriture par `wifi/bss/` ; seuls les BSS dont le SSID
  diffère du SSID invité sont modifiés. La forme exacte du PUT reste à
  confirmer sur firmware réel.
- Livebox : l'interface principale est celle qui ne contient pas « guest » ;
  l'écriture porte `SSID` et `Security.KeyPassPhrase`.
- SFR : neufbox lit `wlan.getInfo` / `wlan5.getInfo` (`wl0.ssid`,
  `wl0.wpakey`) et écrit `wlan.setWl0Ssid` / `wlan.setWl0Wpakey` (idem
  `wlan5`) ; NB6VAC lit `ap_ssid`/`ap_ssid_ac` dans
  `form_access_point_config` et écrit les formulaires
  `form_wlan_encryption` / `form_wlan_ac_encryption`. La radio 5 GHz est
  appliquée seulement si elle existe.
- Bbox : lecture par `GET /wireless/24|5|6`, écriture `PUT /wireless/{bande}`
  avec `ssid` et `wpaKey` ; seules les bandes qui répondent en lecture sont
  écrites.

## Recette sur box réelle

- **Free** : créer l'application, vérifier `estDisponible`, créer une clé
  (durée 1 h), se connecter au SSID invité depuis un téléphone, vérifier
  l'accès Internet, vérifier que `192.168.1.1` et la box HA locale sont
  injoignables, révoquer, vérifier la coupure.
- **Orange** : tester `setWLANConfig` sur l'interface invitée découverte
  (`getMIBs`), vérifier l'isolation, vérifier la reconnexion après rotation.
- **SFR** : vérifier `auth.getToken` sur le modèle (NB6/NB6VAC), créer une clé,
  se connecter au SSID invité, vérifier l'isolation, couper via `guest.disable`.
- **Réseau principal SFR** : lire `wlan.getInfo`, changer SSID/clé, vérifier
  la reconnexion des appareils du propriétaire, puis contrôler que le Wi‑Fi
  invité n'a pas été touché.
- **Réseau principal Bbox** : lire `/wireless/24`, changer `ssid`/`wpaKey`,
  vérifier la même clé sur 5/6 GHz, puis l'isolation invité.
- **Bbox** : vérifier le login (attention au verrouillage 429), créer une clé,
  vérifier que `guest24` et `guest5` portent la même clé, couper le réseau.
- Vérifier la portée du SSID invité dans toutes les pièces (répéteurs/mesh).

## Limites connues

- Aucun test sur box réelle à ce jour (2026-12-04).
- Livebox : noms de services/interfaces variables selon le firmware ;
  l'adapter essaie `NeMo.Intf.guest` puis des noms connus.
- Freebox : `duration` supposée en secondes (à confirmer sur firmware réel) ;
  le SSID invité se règle une fois à la main dans Freebox OS.
- Réseau principal Freebox : la forme du `PUT wifi/bss/{id}` (objet BSS
  complet avec `config.ssid`/`config.key`) n'a pas été vérifiée sur box ;
  à tester en premier.
- Réseau principal Livebox : le SSID est envoyé avec la sécurité dans
  `setWLANConfig` ; certains firmwares peuvent l'ignorer (la clé, elle, est
  bien appliquée).
- Réseau principal SFR/Bbox : les champs suivent les protocoles documentés
  (`wl0.ssid/wpakey`, `ap_ssid*`, `ssid/wpaKey`) mais ne sont pas vérifiés
  sur box réelle ; l'écriture 5 GHz échoue proprement quand la radio est
  absente.
- SFR : deux variantes couvertes (neufbox et NB6VAC), mais les identifiants
  de formulaire NB6VAC peuvent changer avec un firmware ; en cas d'échec,
  l'adapter se déclare indisponible et le repli manuel s'applique.
- Freebox : la version d'API est détectée, mais `wifi/custom_key` et
  `wifi/bss` restent à confirmer sur v4 réelle (le code suit le protocole
  commun ; l'unité de `duration` est supposée en secondes).
- Livebox : capacités variables selon le modèle (Livebox 3 plus limitée) ;
  c'est `NMC.Guest` qui fait foi, sondé à l'exécution.
- Bbox : les chemins sont stables dans la famille v1, mais un firmware peut
  retirer le Wi-Fi invité ou changer la méthode de login ; les deux sont
  détectés, jamais devinés.
- Bbox : l'API v1 est non officielle et peut changer avec un firmware ; le
  login est rate-limité (429) et l'adapter ne réessaie pas.
- SFR et Bbox n'ont pas d'expiration native : `expireLe` est une donnée LCD,
  la révocation coupe le réseau invité au lieu de supprimer une clé.
