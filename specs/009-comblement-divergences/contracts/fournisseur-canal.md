# Contract — Fournisseur canal

```text
Statut : CONTRAT PROPOSÉ — extension de specs/002-parite-lodgify/contracts/fournisseur-canal.md
Version : 1
Source : specs/009-comblement-divergences/spec.md US9
```

## But

Prouver les capacités de chaque fournisseur, pousser les prix par canal et alerter sur la santé.

## Capacités à prouver

| Capacité | Test |
|---|---|
| Écriture disponibilité | un jour fermé puis ouvert |
| Écriture tarifs | un prix pushé, relu |
| Écriture restrictions | stop-sell, min-stay |
| Lecture réservations | réservation créée, annulée |
| Webhooks | événement signé reçu |
| Messaging | `lireMessages`/`envoyerMessage` si déclaré |

## Push

```
prix canal = prix base × (1 + regle_canal)
  -> pousserTarifs([{ date, prixCentimes, ratePlanId }])
  -> journal + empreinte SHA-256
```

## Santé

- `dernier_push_at`, `dernier_pull_at`, `derniere_erreur`, `erreurs_consecutives`.
- Alerte si `dernier_push_at` > seuil configurable (défaut 2 h).
- Une erreur ne bloque pas les autres canaux.

## Invariants

1. Aucune capacité déclarative sans test de contrat.
2. Aucun appel direct OTA hors fournisseur.
3. Un prix par canal ne modifie pas le prix direct.
4. Un stop-sell bloque le site et le canal.
5. Une réservation distante ne peut pas être écrasée par un chevauchement local.
6. Le mapping `externalRatePlanId` est obligatoire si plusieurs plans.

## Erreurs

| Code | HTTP | Sens |
|---|---|---|
| `FOURNISSEUR_NON_CONFIGURE` | 503 | clés |
| `CAPACITE_NON_SUPPORTEE` | 501 | méthode absente |
| `SYNC_CONFLIT` | 409 | divergence |

## Tests

- Contrat sandbox par fournisseur.
- Réconciliation locale/distance.
- Alerte de silence.
