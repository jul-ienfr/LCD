# Contract — Paiement direct

```text
Statut : CONTRAT PROPOSÉ
Version : 1
Source : specs/009-comblement-divergences/spec.md US1
```

## But

Créer une réservation directe avec un échéancier, encaisser chaque échéance et tracer les remboursements.

## Flux

```
POST /reserver (mode instantané)
  -> réservation + taxe + remise + échéancier + échéances
  -> redirection /reserver/[ref]

GET /reserver/[ref]
  -> échéances (type, montant, due le, statut)
  -> bouton Payer pour la prochaine échéance due

POST /reserver/[ref]/checkout
  -> session Stripe Checkout pour l'échéance due
  -> URL de redirection

POST /api/stripe/webhook
  -> checkout.session.completed
  -> PayerEcheance (idempotent)
  -> audit + webhook sortant
```

## Entrées

| Champ | Type | Règle |
|---|---|---|
| `tenant` | string | slug du tenant, obligatoire |
| `logementId` | uuid | logement publié |
| `debut`, `fin` | date | fin > debut, restrictions respectées |
| `voyageurs` | int | 1–20 |
| `nom`, `email` | string | validation existante |
| `codePromo` | string? | promotion applicable |
| `acomptePourcent` | int? | 30 par défaut, 0–100 |
| `joursSoldeAvantArrivee` | int? | 30 par défaut, 0–365 |
| `cautionCentimes` | int? | optionnel |

## Sorties

| Champ | Type | Règle |
|---|---|---|
| `ref` | string | stable, unique par tenant |
| `echeances` | array | acompte, solde, caution si demandée |
| `totalCentimes` | int | nuitées + taxe − remise |
| `statut` | string | `brouillon`, `confirmee`, `en_sejour`, `terminee`, `annulee` |

## Invariants

1. La réservation et ses échéances sont créées dans **une transaction** ; un échec laisse zéro ligne.
2. `PayerEcheance` est idempotent par `(tenant, echeance, ref paiement)`.
3. Le webhook rejoué ne crée ni paiement, ni audit, ni webhook sortant en double.
4. Un paiement ne peut pas dépasser le montant de l'échéance.
5. Un remboursement ne peut pas dépasser le paiement initial.
6. Le mode « sur demande » ne crée pas d'échéancier avant acceptation.
7. Stripe absent : `503` avec message utilisateur, jamais `500`.

## Erreurs

| Code | HTTP | Sens |
|---|---|---|
| `RESERVATION_INVALIDE` | 400 | dates, voyageurs, restriction |
| `PAIEMENT_DEJA_PAYE` | 409 | échéance déjà réglée |
| `PAIEMENT_ANNULE` | 409 | réservation annulée |
| `PAIEMENT_INDISPONIBLE` | 503 | Stripe non configuré |
| `REMBOURSEMENT_INVALIDE` | 400 | montant > paiement |

## Tests

- Domaine : échéancier, remise, taxe, arrondis.
- Application : `ReserverDirect`, `PayerEcheance`, `RembourserPaiement`.
- Contrat Stripe : session, webhook, signature, rejeu.
- E2E : réservation → acompte → solde → remboursement, sans SQL.
