# Wi-Fi au voyageur : QR code et profil iPhone

```text
Statut : ACTIF
Propriétaire : exploitation
Dernière vérification : 2026-12-04
Écrans : /voyageur, /guide/[token], /hote/logements/[id]
```

## Le besoin

Le voyageur doit recevoir le code Wi-Fi et pouvoir l'ajouter à son téléphone
en un geste, sur Android comme sur iPhone.

## Deux formats, une seule source

`logements.wifi_ssid` et `logements.wifi_password` restent la source unique.
Aucune table de partage : une clé tournée par la box met à jour ces colonnes,
donc le QR et le profil suivent immédiatement.

| Format | Usage |
|---|---|
| QR `WIFI:T:WPA;S:…;P:…;;` | **Android et iPhone** : l'appareil photo propose de rejoindre le réseau. Seul geste universel, sans application. |
| Profil `.mobileconfig` | **iPhone** : téléchargement puis « Installer » dans Réglages (`com.apple.wifi.managed`). |

Android n'a pas d'équivalent ouvert au profil : un lien web ne peut pas
ajouter un Wi-Fi sans confirmation de l'utilisateur, par conception du système.
Le QR est donc la voie affichée pour Android ; l'écran le dit explicitement.

## Endpoints

| Route | Réponse |
|---|---|
| `GET /api/wifi/[id]/qr` | SVG du QR (`image/svg+xml`) |
| `GET /api/wifi/[id]/profil` | `.mobileconfig` (`application/x-apple-aspen-config`) |

Accès :

- `?t=` : jeton voyageur **ou** lien guide (HMAC, expiration vérifiée) ;
- sinon, session staff : le logement doit être dans le périmètre (`lecture`
  suffit pour afficher le QR).

Réponses toujours `private, no-store`, `noindex` ; un refus ne révèle pas si
le logement existe (404). Le mot de passe n'est jamais dans l'URL.

## Écrans

- `/voyageur` (lien signé) : bloc « Ajouter le Wi-Fi à mon téléphone » dans le
  guide, en six langues.
- `/guide/[token]` : même bloc.
- `/hote/logements/[id]` : bloc de partage à imprimer ou montrer au voyageur.

## Retrait

Supprimer les deux routes `api/wifi/*` et le composant `wifi-partage.svelte` ;
les écrans retombent sur le texte SSID/mot de passe déjà présent. Aucune
donnée n'est créée par cette fonctionnalité.

## Limites

- Le profil iOS n'est pas signé : iOS affiche « Non signé » et demande une
  confirmation. Une signature Apple Developer exigerait un certificat dédié.
- Le QR contient le mot de passe en clair (norme du format) : ne pas l'afficher
  sur un écran public, et le régénérer après le départ si la clé est partagée.
- Test sur téléphone réel (scan Android + installation iPhone) non automatisé.
