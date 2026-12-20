# Contract — Messagerie OTA

```text
Statut : CONTRAT PROPOSÉ — dépend du fournisseur
Version : 1
Source : specs/009-comblement-divergences/spec.md US5
```

## But

Lire et envoyer les messages OTA via le fournisseur certifié, sans appel direct à Airbnb/Booking.

## Port

```ts
interface FournisseurCanal {
  lireMessages?(input: {
    externalListingId: string;
    depuis: string;
    limite?: number;
  }): Promise<MessageCanalExterne[]>;

  envoyerMessage?(input: {
    externalListingId: string;
    reservationExternalId?: string;
    corps: string;
  }): Promise<{ externalId: string; statut: string }>;
}

interface MessageCanalExterne {
  externalId: string;
  reservationExternalId?: string;
  sens: "entrant" | "sortant";
  canal: "airbnb" | "booking" | "vrbo" | "autre";
  corps: string;
  recuLe: string;
}
```

## Synchronisation

```
cron /api/cron/sync-fournisseurs
  -> pour chaque fournisseur avec messaging
  -> lireMessages(depuis dernier curseur)
  -> dédupliquer par externalId
  -> rattacher au fil (réservation ou email)
  -> stocker message_canal
```

## Invariants

1. Aucun appel direct aux API OTA hors fournisseur certifié.
2. Si `lireMessages`/`envoyerMessage` absent, l'inbox affiche « non disponible » et ne simule rien.
3. Un message OTA ne crée pas un second fil si le voyageur est déjà connu.
4. Une réponse OTA passe par le même fournisseur.
5. Les erreurs fournisseur sont visibles et rejouables.

## Erreurs

| Code | HTTP | Sens |
|---|---|---|
| `MESSAGING_NON_SUPPORTE` | 501 | fournisseur sans messaging |
| `FOURNISSEUR_INDISPONIBLE` | 502 | erreur réseau |
| `MESSAGE_DOUBLON` | 200 | déjà importé, ignoré |

## Tests

- Contrat fournisseur : capabilities déclarées vs réelles.
- Application : mapping fil, dédoublonnage, envoi.
- E2E : message OTA simulé → fil → réponse.
