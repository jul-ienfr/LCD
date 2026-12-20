# Contract — Mobile et PWA

```text
Statut : CONTRAT PROPOSÉ
Version : 1
Source : specs/009-comblement-divergences/spec.md US10
```

## But

Rendre la PWA installable, notifier, et garantir le hors ligne ; décider le natif seulement si nécessaire.

## Manifest

```json
{
  "name": "LCD — conciergerie",
  "short_name": "LCD",
  "start_url": "/",
  "display": "standalone",
  "theme_color": "#…",
  "background_color": "#…",
  "icons": [{"src": "/icons/icon-192.png", "sizes": "192x192"},
            {"src": "/icons/icon-512.png", "sizes": "512x512"}]
}
```

## Push

| Route | Rôle |
|---|---|
| `POST /api/push/abonnement` | enregistrer un abonnement VAPID |
| `POST /api/push/desabonnement` | retirer |
| `POST /api/cron/push` | envoyer les notifications en attente |

## Hors ligne

- `sw.js` met en cache les pages publiques, le guide et les assets hashés.
- Les routes `/hote`, `/supervision`, `/api` ne sont jamais mises en cache.
- Le pointage prestataire est conservé en local et rejoué.

## Invariants

1. Pas de push sans consentement explicite.
2. Pas de cache des données sensibles.
3. Une PWA installée et la version navigateur partagent le même code.
4. iOS sans push : message explicite, pas de fonctionnalité fantôme.
5. Aucun code natif avant la décision D5 documentée.

## Erreurs

| Code | HTTP | Sens |
|---|---|---|
| `PUSH_NON_CONFIGURE` | 503 | clés VAPID |
| `ABONNEMENT_INVALIDE` | 400 | endpoint/clés |
| `CACHE_INDISPONIBLE` | 200 | hors ligne partiel |

## Tests

- Manifest et installation.
- Push abonnement/envoi.
- E2E offline guide et pointage.
