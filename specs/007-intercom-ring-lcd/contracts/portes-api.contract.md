# Contrat — API portes (staff)

**Feature**: `007-intercom-ring-lcd` | **Version**: 1.0.0

Toutes les routes sont staff, sous session, et passent par `verifierAccesApi()` (constitution III).

---

## GET `/hote/portes`

Inventaire site → intercom → porte → logements, filtré par tenant de session.

**Réponse 200**

```json
{
  "sites": [
    {
      "code": "site_santa_severa",
      "nom": "Santa Severa",
      "box": { "boxId": "box-sud", "runtime": "ha", "enLigne": true },
      "intercoms": [
        { "deviceApiId": 12345, "kind": "audio", "libelle": "Intercom hall", "actif": true }
      ],
      "portes": [
        {
          "id": "…",
          "code": "hall",
          "type": "gache_immeuble",
          "intercom": 12345,
          "guardProfile": "standard",
          "logements": ["log1", "log2"],
          "utilisee": true
        }
      ]
    }
  ]
}
```

**Règles**

- `box.enLigne` provient de `RuntimeBox.etat()` ; une box injoignable renvoie `false`, jamais une erreur 500.
- Aucun champ `token`, `jetonRef`, `baseUrl` complet (hôte seul si nécessaire).
- Un logement non associé à une porte n'apparaît dans aucune liste de portes.

## POST `/hote/portes`

Crée une porte.

```json
{ "siteCode": "site_santa_severa", "code": "hall", "type": "gache_immeuble",
  "intercomDeviceApiId": 12345, "scriptCible": "unlock_front", "guardProfile": "standard" }
```

| Cas | Réponse |
|---|---|
| créée | `201 { "id": "…" }` |
| `type` inconnu | `422 { "erreur": "type_inconnu", "valeurs": ["gache_immeuble", …] }` |
| `(site, code)` déjà pris | `409 { "erreur": "code_deja_pris" }` |
| ni intercom ni script cible | `422 { "erreur": "cible_manquante" }` |

## PUT `/hote/portes/{id}/logements`

Remplace l'ensemble des associations d'une porte.

```json
{ "logements": ["log1", "log2"] }
```

**Règles**

- Remplacement total (pas d'ajout incrémental) : l'appelant envoie l'état voulu.
- Un `logementId` d'un autre tenant → `403 { "erreur": "hors_tenant" }` et **aucune** écriture.
- Liste vide acceptée : la porte devient « inutilisée » (invariant I5).
- Réponse `200 { "porte": "hall", "logements": ["log1","log2"] }`.

## POST `/api/portes/ouvrir`

Voir `ouverture.contract.md`.

## POST `/api/ha/evenements`

Webhook entrant signé, émis par la box (FR-014).

**En-têtes** : `X-LCD-Signature: sha256=<hex>`, `X-LCD-Timestamp: <epoch>`.
**Corps** :

```json
{ "type": "porte.ouverture", "site": "site_santa_severa", "porte": "hall",
  "logement": "log1", "outcome": "performed", "reason": "", "at": "2026-12-01T10:00:00Z" }
```

| Cas | Réponse |
|---|---|
| signature valide, horodatage < 300 s | `202`, une ligne `audit_logs` avec `qui: "ha"` |
| signature invalide | `401`, aucune écriture, aucune information sur la cause |
| horodatage trop ancien | `401 { "erreur": "signature_expiree" }` |
| `site` inconnu | `404`, aucune écriture |
| `porte` inconnue pour ce site | `404 { "erreur": "porte_inconnue" }` |

**Règle** : la signature est vérifiée **avant** toute lecture en base, en temps constant (`timingSafeEqual`, modèle `api/box/heartbeat`). Aucun jeton de box n'est loggé, même en cas d'échec.