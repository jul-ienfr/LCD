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

### Livebox

1. Définir un mot de passe d'administration dans l'interface de la box.
   **Changer le mot de passe d'usine** (les 8 premiers caractères de la clé
   Wi-Fi imprimée au dos sont connus de quiconque a vu la box).
2. Renseigner `adminPassword`, `baseUrl`, `ssidInvite`.

### SFR

1. Activer l'accès à distance/local de l'interface et définir le mot de passe
   d'administration (`admin` par défaut).
2. Renseigner `baseUrl` (IP de la box), `adminUser`, `adminPassword`,
   `ssidInvite`.
3. L'adapter parle l'API **neufbox** en XML (`/api/1.0/`) : `auth.getToken`
   puis `guest.setSsid`, `guest.setWpakey`, `guest.enable`.
   Référence de protocole : [sprat/neufbox-client](https://github.com/sprat/neufbox-client)
   (MIT) et [hacf-fr/sfrbox-api](https://github.com/hacf-fr/sfrbox-api) (MIT).
4. Les firmwares récents qui ne servent que des formulaires HTML
   (`NB6VAC`, cf. [sfr-box-toolkit](https://github.com/Charles-HL/sfr-box-toolkit))
   ne répondent pas à `auth.getToken` : `estDisponible()` rend false et la
   clé manuelle est conservée.

### Bbox (Bouygues Telecom)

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
- Capacité optionnelle `WifiPrincipalPort`, testée par `aWifiPrincipal()` :
  Freebox et Livebox l'implémentent ; SFR et Bbox restent sur l'invité.
- Freebox : lecture/écriture par `wifi/bss/` ; seuls les BSS dont le SSID
  diffère du SSID invité sont modifiés. La forme exacte du PUT reste à
  confirmer sur firmware réel.
- Livebox : l'interface principale est celle qui ne contient pas « guest » ;
  l'écriture porte `SSID` et `Security.KeyPassPhrase`.

## Recette sur box réelle

- **Free** : créer l'application, vérifier `estDisponible`, créer une clé
  (durée 1 h), se connecter au SSID invité depuis un téléphone, vérifier
  l'accès Internet, vérifier que `192.168.1.1` et la box HA locale sont
  injoignables, révoquer, vérifier la coupure.
- **Orange** : tester `setWLANConfig` sur l'interface invitée découverte
  (`getMIBs`), vérifier l'isolation, vérifier la reconnexion après rotation.
- **SFR** : vérifier `auth.getToken` sur le modèle (NB6/NB6VAC), créer une clé,
  se connecter au SSID invité, vérifier l'isolation, couper via `guest.disable`.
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
- SFR : l'API neufbox n'est pas garantie sur les firmwares récents
  (NB6VAC servi en formulaires HTML) ; l'adapter ne tente pas le remplissage
  de formulaires, il se déclare indisponible et le repli manuel s'applique.
- Bbox : l'API v1 est non officielle et peut changer avec un firmware ; le
  login est rate-limité (429) et l'adapter ne réessaie pas.
- SFR et Bbox n'ont pas d'expiration native : `expireLe` est une donnée LCD,
  la révocation coupe le réseau invité au lieu de supprimer une clé.
