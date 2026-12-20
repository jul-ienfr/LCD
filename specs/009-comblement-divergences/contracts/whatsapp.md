# Contract — WhatsApp

```text
Statut : CONTRAT PROPOSÉ
Version : 1
Source : specs/009-comblement-divergences/spec.md US5
```

## But

Recevoir et envoyer des messages WhatsApp dans le fil voyageur, avec consentement, fenêtre 24 h et médias.

## Endpoints

| Méthode | Route | Rôle |
|---|---|---|
| GET | `/api/whatsapp/webhook` | vérification `hub.challenge` |
| POST | `/api/whatsapp/webhook` | messages et statuts Meta |
| POST | `/hote/messages/fils/[id]/whatsapp` | envoi depuis l'inbox |
| POST | `/hote/messages/fils/[id]/whatsapp/modele` | envoi template |

## Entrant

- Vérifier `X-Hub-Signature-256` avec `WHATSAPP_APP_SECRET`.
- Extraire `messages[]` : `from`, `id`, `timestamp`, `type`, `text`, `image`, `document`.
- Trouver ou créer le fil par numéro normalisé E.164.
- Stocker le média dans S3, URL signée.
- Mettre à jour `dernier_entrant_le`.
- Répondre `200` même si le message est ignoré (pas de boucle Meta).

## Sortant

- Dans la fenêtre 24 h : texte libre.
- Hors fenêtre : template approuvé uniquement.
- Refuser si `optout.whatsapp` ou consentement absent.
- Tracer `external_id`, statut, erreur.

## Invariants

1. Un message entrant ne crée jamais de doublon (`external_id` unique).
2. Un message sortant échoué est visible et rejouable.
3. Aucun numéro non E.164.
4. Aucun média public sans signature.
5. Aucun envoi automatique sans validation humaine.

## Erreurs

| Code | HTTP | Sens |
|---|---|---|
| `WHATSAPP_NON_CONFIGURE` | 503 | tokens absents |
| `SIGNATURE_INVALIDE` | 401 | webhook non signé |
| `HORS_FENETRE` | 409 | template requis |
| `OPT_OUT` | 403 | consentement retiré |

## Tests

- Contrat Meta : challenge, signature, message texte, média, statut.
- Application : fil, opt-out, template.
- E2E : message entrant → fil → réponse.
