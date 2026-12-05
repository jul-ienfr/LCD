# LCD — Home Assistant

Distribution de la partie Home Assistant de LCD : une intégration pour le
**Marketplace** de Home Assistant, et des blueprints importables.

## Ce que contient ce dépôt

```text
custom_components/lcd/     # l'intégration (Marketplace / HACS)
blueprints/automation/lcd/ # automations prêtes à importer
scripts/                   # script de garde d'ouverture à adapter sur la box
docs/                      # mode d'emploi + décision d'architecture
tests/                     # batterie de tests (harnais HA)
hacs.json                  # manifeste lu par le Marketplace
```

**Un dépôt = un type de contenu.** Ce dépôt ne contient pas d'app HA : le
Marketplace refuse un dépôt qui mélange intégration et apps. Si un service LCD
doit un jour tourner sur la box HAOS, il ira dans un dépôt séparé.

## Installation

### Home Assistant 2026.11 ou plus récent

Le Marketplace est livré avec Home Assistant, sous **Paramètres > Marketplace**.

1. En haut à droite, **Ajouter depuis un lien**.
2. Coller l'URL du dépôt :
   `https://github.com/jul-ienfr/lcd-ha-marketplace`
3. Si le type n'est pas reconnu : choisir **Intégration**, puis **Ajouter**.
4. Ouvrir le dépôt dans la liste, puis **Installer**.
5. **Paramètres > Appareils et services > Ajouter une intégration > LCD**.

L'ajout d'un dépôt personnalisé demande une connexion GitHub (approbation par
code sur github.com). C'est aussi ce qui permet au Marketplace de vérifier les
mises à jour du dépôt toutes les 48 h.

### Home Assistant 2026.10 ou plus ancien

Même dépôt, à déclarer dans **HACS > Dépôts personnalisés**, catégorie
**Integration**. Le reste ne change pas.

### Après une mise à jour

Une mise à jour d'intégration demande un **redémarrage de Home Assistant** ; un
repair propose de le faire. Sur une box qui pilote serrure ou vanne, on planifie
ce redémarrage.

## Ce que l'intégration crée

Une **box = un appareil HA** ; chaque logement de la box fournit :

| Entité | Ce qu'elle dit |
|---|---|
| `sensor.*_alertes` | Combien d'alertes actives sur le logement |
| `sensor.*_occupation` | `occupe` ou `libre` |
| `sensor.*_age_des_donnees` | Depuis combien de secondes la donnée date |
| `sensor.*_prix_direct` | Prix direct du jour |
| `binary_sensor.*_box_injoignable` | La donnée est périmée ou en erreur |
| `binary_sensor.*_copro_verifiee` | La copropriété est vérifiée (sinon mise en ligne bloquée) |
| `button.action_*` | Écritures relayées, **désactivées par défaut** |

Chaque entité porte `stale`, `age_s`, `fetched_at` et `erreurs`. Une donnée
ancienne reste affichée, marquée : un parc éteint ne ressemble jamais à un parc
calme.

## Portes et intercoms (spec 007 — moitié HA)

Le rattachement site → intercom → porte → logements, l'autorisation « ce logement peut-il ouvrir cette porte » et l'audit vivent dans **v2** (PostgreSQL, RLS), pas ici. Cette intégration fournit l'autre moitié : **exécuter un script de garde autorisé, puis rendre compte**.

| Service | Rôle |
|---|---|
| `lcd.ouvrir_porte` | Appelle un script HA (`script_cible`), puis pousse un événement signé vers v2 |
| `lcd.evenement_porte` | Signale une ouverture faite hors LCD (la box pousse, v2 n'interroge jamais la box) |

```yaml
action: lcd.ouvrir_porte
data:
  porte: hall
  script_cible: unlock_garde
  logement_id: log1
  confirme: true
```

**Ce que ce service ne fait pas, et pourquoi c'est voulu** : il ne décide pas
de l'autorisation. Cette décision est prise par v2, en base, *avant* tout appel
réseau (`specs/007-intercom-ring-lcd/contracts/ouverture.contract.md`, étapes
2 → 4). La recopier ici créerait une seconde vérité, périmée dès la première
révocation. Il ne réessaie jamais non plus (FR-011) et ne recopie pas le
cooldown, qui vit dans le script de garde.

Le script `scripts/unlock_garde.yaml` porte la garde réelle (confirmation,
kill-switch, fenêtre horaire, cooldown) et **doit être adapté sur la box** :
il contient le seul `entity_id` d'appareil du projet, dans la configuration de
la box et non dans le code.

### Le script retourne un verdict, il ne lève pas

Point mesuré, pas supposé : un script **top-level** qui fait `stop: error: true`
voit son erreur avalée par Home Assistant, et l'appelant reçoit `None` — comme
pour un succès. Un service qui se fierait à l'exception annoncerait « porte
ouverte » sur un refus.

Chaque issue fait donc `stop` avec `response_variable` :

```yaml
- variables:
    verdict: { ok: false, reason: cooldown_active }
- stop: cooldown
  response_variable: verdict
```

| Réponse du script | Interprétation |
|---|---|
| `{"ok": true}` | ouverture exécutée |
| `{"ok": false, "reason": "…"}` | refus, motif du vocabulaire v2 |
| absente ou malformée | **échec**, jamais succès |

### Options ajoutées

| Option | Rôle |
|---|---|
| `site_code` | Code du site côté v2, pour rattacher l'événement |
| `webhook_url` | `https://…/api/ha/evenements`. Vide = pas d'événement (la porte s'ouvre, l'audit manque) |
| `webhook_secret` | Le même `HA_WEBHOOK_SECRET` que v2 |

L'événement est signé en HMAC-SHA256 (`X-LCD-Signature: sha256=<hex>`) avec
`X-LCD-Timestamp`, exactement ce que v2 recalcule et compare en temps constant.

Les blueprints ne passent pas par le Marketplace : Home Assistant les importe
depuis une URL.

| Blueprint | Ce qu'il fait |
|---|---|
| [Box injoignable](blueprints/automation/lcd/box_injoignable.yaml) | Alerte quand un logement reste injoignable au-delà d'un délai |
| [Alerte logement](blueprints/automation/lcd/alerte_logement.yaml) | Notifie sur une **nouvelle** alerte d'un logement |

Import : **Paramètres > Automatisations > Blueprints > Importer un blueprint**,
puis coller l'URL GitHub du fichier. Pour une mise à jour, réimporter : Home
Assistant n'a pas d'entité de mise à jour pour les blueprints et ne prévient
pas qu'une nouvelle version existe.

## Documentation

- [Mode d'emploi de l'intégration](docs/integration-lcd.md) — configuration,
  options, écritures, dépannage.
- [Passage V1 → V2](docs/passage-v1-v2.md) — qui décide, qui exécute, qui
  journalise ; checklist de migration d'une box.
- [ADR-008 — Marketplace](docs/ADR-008-marketplace.md) — pourquoi deux dépôts,
  pourquoi les blueprints par URL, et l'écart d'authentification ouvert.

## Sécurité et limites

- **Lecture par défaut.** Les écritures sont des boutons désactivés dans le
  registre HA ; il faut les activer exprès.
- **Aucun compte machine inventé.** Un bouton exige un `qui`humain
  (`v2/data/migration-v1/acces.yaml`), sinon il refuse de partir.
- **La passerelle reste seule juge** de l'allowlist, du RBAC et du journal.
- **Pas d'authentification machine côté passerelle aujourd'hui** : l'intégration
  envoie un jeton si on en configure un, mais la passerelle l'ignore encore.
  Ne pas exposer la passerelle hors du réseau WireGuard tant que ce point n'est
  pas tranché (voir ADR-008).

## Tests

```bash
python -m venv .venv
.venv/bin/pip install pytest-homeassistant-custom-component
.venv/bin/python -m pytest tests -q
```

Le harnais HA a besoin de Linux (il verrouille les sockets et n'admet pas la
boucle Proactor de Windows). Sur Windows, lancer la batterie dans un conteneur
`python:3.12-slim`, comme en production.

**Résultat attendu** : `40 passed`, 0 échec. La batterie remplace une fixture
du harnais (`tests/conftest.py`) pour tolérer un unique thread interne de Home
Assistant (`_run_safe_shutdown_loop`) que ce harnais n'admet pas ; toute autre
fuite — tâche, minuterie, thread, route respx — échoue toujours.
