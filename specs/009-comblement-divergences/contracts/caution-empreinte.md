# Contract — Caution par empreinte

```text
Statut : CONTRAT PROPOSÉ
Version : 1
Source : specs/009-comblement-divergences/spec.md US2
```

## But

Préautoriser une carte sans débit, capturer tout ou partie après l'état des lieux, libérer le reste.

## Flux

```
POST /hote/cautions/empreinte
  -> PaymentIntent capture_method=manual
  -> caution.mode=empreinte, statut=recue, empreinte_id=pi_...

POST /hote/cautions/[id]/capturer
  -> capture amount_to_capture
  -> caution.statut=retenue, montant_capture, motif

POST /hote/cautions/[id]/liberer
  -> cancel PaymentIntent
  -> caution.statut=restituee

POST /api/stripe/webhook
  -> payment_intent.succeeded | canceled | amount_capturable_updated
  -> mise à jour caution + audit
```

## Entrées

| Champ | Type | Règle |
|---|---|---|
| `reservationId` | uuid | réservation du tenant |
| `montantCentimes` | int | > 0, ≤ 10 000 000 |
| `emailClient` | string? | pour Stripe |
| `montantRetenuCentimes` | int | 0..caution |
| `motif` | string | obligatoire si capture > 0 |

## États

```
attendue -> recue -> restituee
                  -> retenue
```

Aucune transition inverse. Une capture partielle reste `retenue` ; le reste est libéré par `annulerEmpreinte` si le provider le permet, sinon documenté.

## Invariants

1. Aucun débit à la création de l'empreinte.
2. `empreinte_id` n'est jamais exposé au voyageur.
3. Capture et libération sont idempotentes par `caution_id`.
4. Une capture ne peut pas dépasser le montant de la caution.
5. Toute action est auditée (`qui`, `montant`, `motif`, `empreinte_id`).
6. Au-dessus du seuil `SEUIL_VALIDATION_CAUTION_CENTIMES`, validation à quatre yeux.
7. Empreinte expirée : alerte et passage à un mode alternatif, jamais `recue` silencieux.

## Erreurs

| Code | HTTP | Sens |
|---|---|---|
| `CAUTION_INVALIDE` | 400 | montant, état, empreinte |
| `CAUTION_EXPIREE` | 409 | autorisation expirée |
| `CAUTION_DEJA_CAPTUREE` | 409 | double capture |
| `PAIEMENT_INDISPONIBLE` | 503 | Stripe non configuré |

## Tests

- Domaine : transitions, seuils, montants.
- Application : `GererCaution` (empreinte, capture, libération).
- Contrat Stripe : `requires_capture`, `succeeded`, `canceled`, rejeu.
- E2E : caution 500 €, capture 120 €, libération du reste.
