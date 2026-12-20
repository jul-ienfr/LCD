# Contract — Guide voyageur

```text
Statut : CONTRAT PROPOSÉ
Version : 1
Source : specs/009-comblement-divergences/spec.md US6
```

## But

Un guide par logement, 6 langues, QR/lien signé, recommandations, commerces, contact, offline, PDF.

## Endpoints

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/guide/[token]` | guide public signé |
| GET | `/hote/logements/[id]/guide` | édition |
| GET | `/hote/logements/[id]/guide/qr` | QR PNG/SVG |
| POST | `/hote/logements/[id]/guide/recommendations` | ajouter un lieu |
| POST | `/hote/logements/[id]/guide/pdf` | export PDF |
| POST | `/api/guide/[token]/message` | contacter l'hôte |

## Sections

`arrivee`, `wifi`, `sejour`, `depart`, `urgence`, `recommandations`.

## Invariants

1. Le token est HMAC, 60 jours, vérifié avant toute lecture.
2. Une section manquante retombe sur la langue par défaut puis le français.
3. Les recommandations ne sont visibles que si `visible_guide=true`.
4. Le contact hôte crée un message dans le fil, jamais un email direct non tracé.
5. Le guide reste lisible offline via le service worker.
6. Aucune donnée d'un autre tenant.

## Erreurs

| Code | HTTP | Sens |
|---|---|---|
| `TOKEN_INVALIDE` | 401 | signature/expiration |
| `GUIDE_INDISPONIBLE` | 404 | logement non publié |

## Tests

- Domaine : sections, langues, repli, token.
- Application : édition, QR, recommandations.
- E2E : QR → guide → langue → recommandation → message.
