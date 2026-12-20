# Agent local de l'appartement

LCD est hébergé **hors** de l'appartement. Ni la box opérateur
(`192.168.1.1`, `mafreebox.freebox.fr`…) ni Home Assistant ne sont joignables
depuis l'extérieur. Le sens est donc inversé : **l'agent sort**, LCD n'entre
jamais.

```
        Internet / WireGuard                    LAN de l'appartement
 ┌──────────────────────────┐          ┌──────────────────────────────────┐
 │ LCD (hébergé)            │          │ Agent local                      │
 │  - décide                │  HTTPS   │  - interroge LCD (sortant)       │
 │  - met la commande       │◀─────────│  - réclame, exécute, répond      │
 │    en file               │  (poll)  │  - parle à la box opérateur      │
 │  - applique le résultat  │          │    et à Home Assistant en LAN    │
 └──────────────────────────┘          └──────────────────────────────────┘
```

Aucun port entrant n'est ouvert dans l'appartement ; compatible CGNAT.

## Deux chemins réseau, un seul protocole

Le site porte `agent_transport` :

| Valeur      | Chemin                                             | Usage |
| ----------- | -------------------------------------------------- | ----- |
| `https`     | L'agent joint l'URL publique de LCD en HTTPS       | Défaut, aucun VPN |
| `wireguard` | L'agent joint LCD à travers un tunnel WireGuard    | Réseau privé, pas d'exposition publique de l'API agent |

Dans les deux cas l'agent **initie** la connexion. Le choix se fait par site
dans `/hote/portes` ; il ne change pas le protocole, seulement `LCD_URL` dans
la configuration de l'agent.

## Appairage

1. `/hote/portes` → carte du site → **Appairer / renouveler le jeton**.
2. LCD affiche un jeton `lcd_agent_…` **une seule fois**. La base ne conserve
   que son empreinte SHA‑256 et un préfixe d'affichage.
3. Copier le jeton dans `LCD_AGENT_TOKEN` de l'agent.
4. Choisir le chemin réseau (`HTTPS public` ou `Tunnel WireGuard`).
5. Démarrer l'agent : son dernier contact et sa version apparaissent sur la
   carte du site.

Révoquer le jeton coupe immédiatement les réclamations ; les commandes en
attente expirent au bout d'une heure.

## Déploiement de l'agent

Prérequis : Node.js ≥ 24 dans l'appartement (mini‑PC, Raspberry Pi, container
sur la box Home Assistant).

```bash
cd v2
npm run agent:local   # lit .env.agent (LCD_URL, LCD_AGENT_TOKEN, …)
```

Ou en variables d'environnement directes :

```bash
cd v2
LCD_URL=https://lcd.example.fr \
LCD_AGENT_TOKEN=lcd_agent_… \
WIFI_BOX_CONFIG='{"log1":{"operateur":"free","baseUrl":"http://mafreebox.freebox.fr","appId":"fr.lcd.log1","appToken":"…","ssidInvite":"LCD-Guest-log1"}}' \
npx tsx scripts/agent-local.ts
```

Variables :

| Variable              | Rôle |
| --------------------- | ---- |
| `LCD_URL`             | Base de LCD : URL publique HTTPS, ou adresse du pair LCD dans le tunnel WireGuard (`http://10.10.0.1:3000`) |
| `LCD_AGENT_TOKEN`     | Jeton du site, affiché une fois dans `/hote/portes` |
| `WIFI_BOX_CONFIG`     | Même format que le serveur, indexé par **code logement**. Reste dans l'appartement. |
| `BOX_RUNTIME_CONFIG`  | Accès Home Assistant (`{boxId:{baseUrl,token}}`) pour les lectures et commandes HA. Reste dans l'appartement. |
| `AGENT_NOM`           | Identifiant libre (défaut : hôte + PID) |
| `AGENT_INTERVALLE_MS` | Intervalle entre deux long-polls (défaut 5 000 ms ; minimum 1 000) |
| `AGENT_VERSION`       | Version affichée dans LCD |

### systemd

```ini
[Unit]
Description=LCD — agent local de l'appartement
After=network-online.target
Wants=network-online.target

[Service]
WorkingDirectory=/opt/lcd/v2
EnvironmentFile=/etc/lcd/agent.env
ExecStart=/usr/bin/npx tsx scripts/agent-local.ts
Restart=always
RestartSec=10
User=lcd-agent

[Install]
WantedBy=multi-user.target
```

`/etc/lcd/agent.env` contient `LCD_URL`, `LCD_AGENT_TOKEN` et
`WIFI_BOX_CONFIG` (droits `600`, propriétaire `lcd-agent`).

### Container / add‑on Home Assistant

L'agent est un simple processus Node : une image `node:24-alpine`, le dépôt
`v2` monté ou copié, et la même commande suffisent. Pour un add‑on, exposer
`LCD_URL`, `LCD_AGENT_TOKEN`, `WIFI_BOX_CONFIG` et, si la box HA est pilotée,
`BOX_RUNTIME_CONFIG` dans la configuration de l'add‑on, puis lancer
`npx tsx scripts/agent-local.ts`. Le Wi‑Fi passe directement à la box
opérateur sur le LAN ; les commandes HA passent par l'intégration LCD de la
box (`/api/lcd/commander`), exactement comme le faisait LCD en direct.

### WireGuard

Le pair LCD expose l'API LCD sur l'adresse du tunnel (ex. `10.10.0.1:3000`) ;
`LCD_URL` prend cette adresse. L'agent n'a alors besoin d'aucune exposition
publique. Le jeton reste obligatoire : WireGuard protège le transport, pas
l'autorisation.

## Protocole

### Réclamer un lot

```http
POST /api/agent/commandes
Authorization: Bearer lcd_agent_…
Content-Type: application/json

{ "agent": "raspberry-appart", "version": "1.0.0", "limite": 5, "attenteMs": 20000 }
```

`attenteMs` (0 à 25 000) ouvre un **long-poll** : la requête reste ouverte et
rend la commande dès qu'elle est enfilée, sans scrutation serrée. Sans
commande, elle rend une liste vide à l'échéance. Chaque vérification reprend
un bail dans sa propre transaction : aucun verrou n'est tenu pendant
l'attente.

```json
{
  "ok": true,
  "site": { "code": "box-sud", "nom": "Box Sud", "transport": "https" },
  "commandes": [
    {
      "ref": "wifi:5f0c…:2026-12-02",
      "type": "wifi_invite_creer",
      "payload": {
        "logementCode": "log1",
        "depart": "2026-12-02",
        "dureeHeures": 28,
        "libelle": "LCD log1 · 2026-12-02",
        "ssidActuel": "LCD-Guest-log1",
        "cleActuelle": "…",
        "expireActuelle": "2026-12-01T…",
        "externalIdActuel": "…"
      },
      "expireLe": "2026-12-01T11:00:00.000Z",
      "bailJusqua": "2026-12-01T10:02:00.000Z"
    }
  ]
}
```

La réclamation est atomique (`FOR UPDATE SKIP LOCKED`) avec un bail de deux
minutes. Un agent mort est remplacé au tour suivant ; un retardataire ne peut
pas écraser le résultat du nouveau détenteur.

### Rendre le résultat

```http
POST /api/agent/commandes/{ref}/resultat
Authorization: Bearer lcd_agent_…
Content-Type: application/json

{
  "agent": "raspberry-appart",
  "statut": "reussie",
  "resultat": {
    "statut": "rotation",
    "cle": "Abcdef234567",
    "ssid": "LCD-Guest-log1",
    "expireLe": "2026-12-03T10:00:00.000Z",
    "externalId": "invite-42"
  }
}
```

`statut` vaut `reussie` ou `echec` (`erreur` texte libre, tronqué à 2 000
caractères). L'appel est idempotent : un rejeu après réponse perdue retrouve
la commande terminale et ne réapplique rien.

### Types de commandes

| Type                   | Payload | Résultat attendu |
| ---------------------- | ------- | ---------------- |
| `wifi_invite_creer`    | code logement, départ, durée, état actuel de la clé | `rotation`, `conservee` ou `repli_manuel` |
| `wifi_principal_changer` | code logement, SSID, clé, ancienne clé principale | `{ ssid, cle }` réellement appliqués |
| `ha_lire`              | `boxId`, liste de cibles | `{ etats: { cible: valeur } }` |
| `ha_commander`         | `boxId`, domaine, service, cible, valeur, attribut, `confirme` | `{ ok: true }` |

L'agent exécute les mêmes adapters que le serveur
(`infrastructure/adapters/wifi-invite/`, `infrastructure/adapters/ha-box.ts`)
et les mêmes décisions (`GererWifiInvite`, capacité HA) : aucune règle métier
n'est dupliquée.

Les commandes HA ont une **validité de 60 secondes**, contre une heure pour le
Wi‑Fi. C'est volontaire : une ouverture de porte décidée maintenant ne doit
jamais s'exécuter dix minutes plus tard si l'agent revient en ligne. Si
l'attente côté LCD expire, la commande encore en attente est annulée
(`expirer`) ; une commande déjà réclamée peut toutefois aboutir, et l'API HA
rend alors « box injoignable » sans certitude contraire — c'est la limite
normale d'un système distribué. Pour une porte, le geste reste à confirmer
par l'utilisateur.

## Sécurité

- **Jeton par site**, jamais partagé entre appartements. Seule l'empreinte
  SHA‑256 est en base ; le clair n'est affiché qu'à la création.
- **TLS obligatoire** en HTTPS public. En WireGuard, le tunnel assure le
  transport ; le jeton reste exigé (un pair VPN compromis ne suffit pas).
- **Aucun secret de box chez LCD** : les identifiants d'administration
  (`WIFI_BOX_CONFIG`) et le jeton Home Assistant (`BOX_RUNTIME_CONFIG`) ne
  quittent pas l'agent. LCD n'envoie que des paramètres logiques.
- **Lecture défensive des résultats** : SSID vide, clé hors 8‑63 caractères ou
  date invalide ⇒ résultat rejeté en bloc, rien n'est écrit dans le guide.
- **Limite de débit** en mémoire (240 appels/minute par empreinte) et
  comparaison à temps constant de l'empreinte.
- **Audit** : chaque rotation appliquée écrit `logement.wifi_rotation` avec
  `source: agent_local`, sans clé en clair.

## Limites connues

- Wi‑Fi et Home Assistant passent par l'agent quand le logement est rattaché à
  un site appairé. Les écrans d'états HA utilisent le même port : une lecture
  manquée garde la dernière valeur connue en base, jamais une valeur inventée.
- La validation sur box réelle reste à faire (voir la recette dans
  `docs/wifi-invite.md`) : aucun matériel opérateur n'est disponible en
  développement. Le parcours agent est couvert de bout en bout avec une box
  simulée par l'API.
- L'agent ne stocke aucun état métier : une commande expirée doit être
  relancée depuis l'écran. C'est volontaire — rejouer une rotation décidée
  pour un séjour déjà commencé serait pire qu'une absence de rotation.
- Les commandes de porte restent sensibles au délai réseau : le long-poll
  réduit l'attente à la durée d'exécution, mais une coupure entre l'envoi et
  la réponse peut laisser un doute. Le geste doit être confirmé à l'écran.

## Vérifications

```bash
npx vitest run tests/domain/agent-local.test.ts tests/application/agent-local.test.ts \
  tests/application/port-ha-sites.test.ts
npm run db:test-migrations      # 0128-0129 : table, RLS, fonction SECURITY DEFINER
npx playwright test e2e/agent-local.spec.ts --project=js
npx svelte-check --tsconfig ./tsconfig.json
```

Parcours manuel :

1. `/hote/portes` : appairer un site, copier le jeton, vérifier qu'il n'est
   plus affiché après rechargement.
2. Démarrer l'agent ; vérifier « Dernier contact ».
3. `/hote/logements/<id>` : tourner la clé. Sans agent, la commande reste
   « en attente » puis expire ; avec l'agent, elle passe à « réussie » et le
   QR voyageur utilise la nouvelle clé.
4. Depuis un écran HA ou `/api/ha/commander`, ouvrir une porte ou changer une
   consigne : la commande apparaît dans les dernières commandes du logement
   et l'agent l'exécute sur la box.
5. Révoquer le jeton ; vérifier que l'agent reçoit 401 et que l'écran repasse
   à « Aucun agent appairé ».
