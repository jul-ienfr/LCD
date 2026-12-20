# Contract — Avis et réputation

```text
Statut : CONTRAT PROPOSÉ
Version : 1
Source : specs/009-comblement-divergences/spec.md US7
```

## But

Importer les avis OTA, les agréger, permettre une réponse et relancer un avis.

## Endpoints

| Méthode | Route | Rôle |
|---|---|---|
| POST | `/api/cron/avis-ota` | import fournisseur |
| GET | `/hote/avis` | liste, moyenne, filtres |
| POST | `/hote/avis/[id]/reponse` | réponse + validation |
| POST | `/hote/avis/[id]/moderation` | masquer/publier |
| POST | `/api/cron/demandes-avis` | J+1 et J+7 |
| GET | `/avis/[token]` | dépôt d'un avis interne |

## Modèle

`avis` : `source`, `external_id`, `date_externe`, `note`, `texte`, `reponse`, `repond_le`, `statut`.

## Invariants

1. Déduplication par `(tenant, source, external_id)`.
2. Un avis importé n'écrase pas une réponse locale.
3. La moyenne est calculée par logement et par canal, jamais globale sans filtre.
4. Une relance J+7 n'est envoyée qu'une fois par réservation.
5. Une réponse est un brouillon IA validé par un humain.
6. Toute modération est auditée.

## Erreurs

| Code | HTTP | Sens |
|---|---|---|
| `AVIS_DOUBLON` | 200 | déjà importé |
| `AVIS_INVALIDE` | 400 | note/texte |
| `SOURCE_NON_SUPPORTEE` | 501 | fournisseur sans avis |

## Tests

- Domaine : moyenne, dédoublonnage, note.
- Application : import, réponse, relance.
- E2E : avis importé → moyenne → relance.
