# Contrat — Ouverture d'une porte

**Feature**: `007-intercom-ring-lcd` | **Version**: 1.0.0

Le seul chemin par lequel LCD peut ouvrir une porte. Un seul point d'entrée, cinq refus, une ligne d'audit par demande.

---

## Surface

```
POST /api/portes/ouvrir
```

**Corps**

```json
{ "logementId": "…uuid…", "porteId": "…uuid…", "confirme": true, "source": "manuel" }
```

| Champ | Requis | Note |
|---|---|---|
| `logementId` | oui | logement de la session, vérifié contre le tenant |
| `porteId` | oui | UUID interne, jamais un `entity_id` |
| `confirme` | oui | `true` explicite ; absent ou `false` → `confirmation_requise` |
| `source` | non | `manuel` (défaut) \| `automation` |

**Réponse 200 — exécuté**

```json
{ "outcome": "performed", "reason": "", "porte": "hall", "logement": "log1", "dureeMs": 412 }
```

**Réponse 200 — refusé ou échoué** (même forme, jamais un 5xx pour un refus métier)

```json
{ "outcome": "refused", "reason": "cooldown_active", "porte": "hall", "logement": "log1" }
```

Codes HTTP : `200` pour tout résultat métier (y compris refus), `400` pour un corps invalide, `403` pour un logement hors tenant, `503` pour une configuration de box absente.

---

## Séquence obligatoire

1. **Valider le corps** — types, UUID, `confirme === true`. Échec → audit `confirmation_requise`, aucun réseau.
2. **Résoudre le couple** — une seule requête (cf. `data-model.md` §4). Zéro ligne → audit `non_autorise`, aucun réseau.
3. **Dériver l'objet logique** — `logX_ouvrir_<porte>`, où `logX` est le code du logement et `<porte>` le code de la porte.
4. **Résoudre la box** — table `sites` d'abord, repli `BOX_RUNTIME_CONFIG`. Échec → audit `box_injoignable`.
5. **Appeler** `RuntimeBox.executer(boxId, scriptCible, { porte, logement, source, actor })`.
6. **Écrire l'audit** — exactement une ligne, quel que soit le chemin.

L'ordre 2 → 4 est une exigence de sécurité : aucun appel réseau ne doit être possible sans que l'autorisation ait été établie en base.

## Motifs

Le vocabulaire de `data-model.md` §6 fait foi. Table de correspondance HA → LCD :

| Réponse HA | Motif LCD |
|---|---|
| `ok` | `""` (exécuté) |
| `cooldown_active` | `cooldown_active` |
| `disabled`, `outside_schedule` | `garde_refusee` |
| erreur réseau / timeout | `box_injoignable` |
| toute autre valeur | `garde_refusee`, texte d'origine en `payload.erreur` |

## Audit

Une ligne `audit_logs` par demande :

```json
{ "qui": "<user id>", "action": "porte.ouverture", "cible": "hall", "ref": "log1",
  "payload": { "outcome": "performed|refused|failed", "reason": "…",
               "source": "manuel|automation", "boxId": "box-sud", "dureeMs": 412 } }
```

Inchangé : aucun jeton, aucun `base_url` complet, aucun `entity_id`.

## Interdictions

- **Ne jamais réémettre** après une erreur réseau (FR-011). Le statut d'une écriture sans idempotence est inconnu ; un second appel peut ouvrir deux fois.
- **Ne jamais** accepter un `entity_id` ou un nom de script en entrée. Seuls des UUID internes.
- **Ne jamais** lire le cooldown côté LCD : il vit dans HA, et le dupliquer créerait deux vérités.
- **Ne jamais** appeler `button.press` Ring directement. Le chemin est `script_cible`, et le script de garde est le seul à presser le bouton (R8).

## Règle de déploiement HA associée

`ring_intercom_talk_ha_card`, réglage `tuer_action` : **uniquement** un script qui appelle `script.unlock_front`. Jamais `button.*`, `lock.*`, `switch.*` ni un domaine.service arbitraire (R9). Une carte mal configurée contourne tout le présent contrat sans qu'aucune ligne de code LCD ne soit en cause.