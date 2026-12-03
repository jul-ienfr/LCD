# Contrat — Commande Home Assistant

**Feature** : `008-controle-ha-depuis-lcd` | **Version** : 1.0.0

Le seul chemin par lequel LCD commande un appareil du logement. Une capacité,
une cible, une valeur, un acteur, une référence.

---

## Surface côté LCD

```
POST /api/ha/commander
```

**Corps**

```json
{
  "logementId": "…uuid…",
  "capacite": "consigne_clim",
  "cible": "clim_salon",
  "valeur": 22,
  "source": "ecran",
  "ref": "HA-clim-1712345678"
}
```

| Champ | Requis | Note |
|---|---|---|
| `logementId` | oui | vérifié contre le périmètre de l'acteur |
| `capacite` | oui | clé de `capacites.yaml`, sinon `capacite_inconnue` |
| `cible` | oui | nom logique, jamais un `entity_id` |
| `valeur` | oui | type dépendant de la capacité |
| `ref` | oui | idempotence, 24 h |
| `source` | non | `ecran` (défaut), `automation` |

L'acteur n'est **jamais** dans le corps : il vient de la session ou du jeton
vérifié. Un corps qui porte un acteur est ignoré, et le fait est journalisé.

**Réponse 200 — exécuté et vérifié**

```json
{
  "outcome": "performed",
  "reason": "",
  "capacite": "consigne_clim",
  "valeurAppliquee": 22,
  "verifieA": "2026-12-02T15:00:10Z"
}
```

**Réponse 200 — accepté sans effet**

```json
{ "outcome": "sans_effet", "reason": "etat_inchange" }
```

**Réponse 200 — refusé** (toujours 200 pour un refus métier, jamais 5xx)

```json
{ "outcome": "refused", "reason": "hors_fenetre" }
```

Codes HTTP : `400` corps invalide, `403` hors périmètre, `404` logement inconnu,
`429` quota dépassé, `503` configuration absente.

---

## Séquence obligatoire

1. **Identifier l'acteur** — session staff, ou jeton voyageur vérifié.
2. **Résoudre le droit** — `(logement, profil, capacite, cible)` ; absent →
   `non_autorise`, aucun réseau.
3. **Résoudre la fenêtre** — via `fenetreSejour`, à l'instant courant. Refus →
   `hors_fenetre`, `sejour_annule` ou `sejour_cloture`.
4. **Valider la valeur** — bornes de `capacites.yaml` ; hors bornes →
   `hors_bornes`, aucun réseau.
5. **Vérifier le quota** — par capacité, par logement, par heure.
6. **Appliquer** — appel HA.
7. **Vérifier** — relire l'état à +3 s puis +10 s.
8. **Journaliser** — une ligne `commandes_ha` + une ligne `audit_logs`.

L'ordre 2 → 3 est une exigence de sécurité : aucun appel réseau avant que le
droit **et** la fenêtre soient établis.

---

## Le canal vers HA

### Capacité → moteur

`capacites.yaml` (sur la box, versionné) :

```yaml
consigne_clim:
  domaine: climate
  service: set_temperature
  attribut: temperature
  type: nombre
  bornes: { min: 16, max: 30, pas: 1 }
  verification:
    lecture: temperature
    tolerance: 0.5
    delai_s: 10
  quota: { max: 10, fenetre_s: 3600 }
```

### Deux voies d'appel

| Voie | Quand | Comment |
|---|---|---|
| `lcd.commander` (intégration) | nominal | service HA, schéma fermé |
| `script.<capacite>` (repli) | intégration indisponible | `POST /api/services/script/<nom>` |

Le repli utilise `RuntimeBox.executer`, qui sait déjà poster sur
`/api/services/…`. La borne reste appliquée par le script.

---

## Fenêtre et identité

| Règle | Forme |
|---|---|
| Le jeton porte l'identité | `reservationId` uniquement |
| La fenêtre est dérivée | `fenetreSejour(reservation, logement, clôture)` |
| Hors fenêtre | action refusée, lecture maintenue |
| Séjour annulé | aucune action |
| Séjour clôturé | aucune action à partir de `fin_reelle` |

---

## Idempotence

`ref` identifie une intention dans une **fenêtre de 10 secondes** :

- même `ref` rejoué < 10 s → réponse en cache, aucun second appel ;
- même capacité, même valeur, < 10 s, `ref` différent → traité comme le même
  geste (le `ref` est recalculé côté client) ;
- > 10 s → nouveau geste légitime.

---

## Interdictions

- Jamais `domaine.service` arbitraire.
- Jamais d'`entity_id` dans une requête LCD → HA.
- Jamais de cache de fenêtre au-delà de la requête.
- Jamais de rejeu sur erreur réseau.
- Jamais d'action sur un appareil hors `capacites.yaml`.