# Intégration LCD pour Home Assistant

Cette page est le mode d'emploi de l'intégration, pas la décision d'architecture
(voir `ADR-008-marketplace.md`).

## Ce qu'elle fait

L'intégration relie Home Assistant à la **passerelle parc LCD** (celle qui
tournait sur le VPS du parc, supprimée avec la V1 le 2026-12-04). Elle lit l'aperçu du
parc et le présente comme des entités HA, une box devenant un appareil.

Elle ne parle **jamais** aux moteurs directement, et ne contourne aucune règle
de la passerelle : allowlist d'écriture, `qui` humain, `ref` idempotent et
journal restent tenus par la passerelle.

Pour l'ouverture de porte V2 (décision en base dans v2, exécution par script HA
de garde, événement signé), voir [Passage V1 → V2](passage-v1-v2.md).

## Entités créées

Pour chaque logement du parc, une entité par ligne :

| Entité | Type | Signification |
|---|---|---|
| `sensor.<nom>_alertes` | capteur | Nombre d'alertes actives du logement |
| `sensor.<nom>_occupation` | capteur | `occupe` / `libre` selon le moteur decision |
| `sensor.<nom>_age_des_donnees` | capteur | Âge de la donnée, en secondes |
| `sensor.<nom>_prix_direct` | capteur | Prix direct du jour, si la grille 7 jours le donne |
| `binary_sensor.<nom>_box_injoignable` | binaire | `on` = donnée périmée ou erreur de fan-out |
| `binary_sensor.<nom>_copro_verifiee` | binaire | `off` = mise en ligne bloquée (REQ-L-001) |
| `button.action_<action>_<nom>` | bouton | Écriture relayée. **Désactivés par défaut** |

Toutes les entités exposent `stale`, `age_s`, `fetched_at` et `erreurs`. Une
donnée périmée reste affichée, marquée : elle n'est jamais déguisée en donnée
fraîche, et un parc éteint ne ressemble jamais à un parc calme.

## Installation

### HA 2026.11 ou plus récent (Marketplace)

1. **Paramètres > Marketplace**.
2. En haut à droite, **Ajouter depuis un lien**.
3. Entrer l'URL du dépôt : `https://github.com/jul-ienfr/lcd-ha-marketplace`.
4. Si le type n'est pas reconnu : choisir **Intégration**, puis **Ajouter**.
5. Ouvrir le dépôt, **Installer**.
6. **Paramètres > Appareils et services > Ajouter une intégration > LCD**.

L'ajout d'un dépôt personnalisé demande une **connexion GitHub** (code à
recopier sur github.com). Sans elle, les mises à jour du dépôt personnalisé ne
sont pas vérifiées.

### HA 2026.10 ou plus ancien (HACS)

Le dépôt personnalisé se déclare dans **HACS > Dépôts personnalisés**,
catégorie **Integration**, avec la même URL. Le reste est identique.

### Après une mise à jour

Une mise à jour d'intégration demande un **redémarrage de Home Assistant**. Un
repair propose de le faire. Sur une box qui pilote des serrures ou une vanne,
planifier ce redémarrage.

## Configuration

| Champ | Rôle |
|---|---|
| **Adresse** | URL de la passerelle parc, ex. `https://parc.exemple.fr` ou `http://10.99.0.1:8443`. Un schéma absent est complété en `http://`. |
| **Jeton** | Optionnel. Envoyé en `Authorization: Bearer`. La passerelle ne le vérifie pas encore (voir ADR-008, écart ouvert). |
| **Vérifier le certificat TLS** | À décocher uniquement pour un certificat auto-signé de test. |

L'adresse est contrôlée à l'ajout : `/ready` doit répondre `ok`. Une passerelle
qui répond `503` n'est pas prête (`boxes.yaml` vide ou sans endpoints) et
l'entrée n'est pas créée.

### Options

| Option | Rôle |
|---|---|
| **Intervalle de rafraîchissement** | 60 à 3600 s, défaut 300. La passerelle a son propre cache de 90 s : descendre plus bas ne rafraîchit rien. |
| **Compte humain (`qui`)** | Identifiant d'une personne de `v2/data/migration-v1/acces.yaml`. Obligatoire pour les boutons. |
| **Vérifier le certificat TLS** | Identique au champ de configuration. |
| **Code site (`site_code`)** | Identifiant du site pour les événements porte envoyés à v2. |
| **URL webhook v2 (`webhook_url`)** | Endpoint qui reçoit les événements signés, ex. `https://v2.exemple.fr/api/ha/evenements`. |
| **Secret webhook (`webhook_secret`)** | Secret HMAC partagé avec v2. Ne jamais le coller dans un ticket ou un journal. |

## Écritures (boutons)

Trois boutons sont fournis par logement, **désactivés par défaut** :
`confirmer`, `cloture_menage`, `mission`. Pour les utiliser :

1. Renseigner `qui` dans les options de l'intégration.
2. Activer les entités bouton concernées dans les paramètres du registre.

Sans `qui`, l'appui échoue avec un message explicite : la passerelle refuse les
comptes machine, et l'intégration n'en invente pas.

Les actions absentes (`prix`, `debiter`, `restituer_caution`, documents) ne sont
**pas** exposées : elles demandent une saisie (montant, justificatifs, type de
document) qui n'a pas sa place sur un bouton muet. Elles restent dans l'UI LCD.

## Ouverture de porte (V2)

Deux services, pour le flux décrit dans [Passage V1 → V2](passage-v1-v2.md) :

| Service | Rôle |
|---|---|
| `lcd.ouvrir_porte` | Exécute un script HA de garde, puis pousse un événement signé à v2 |
| `lcd.evenement_porte` | Signale une ouverture faite hors LCD |

```yaml
action: lcd.ouvrir_porte
data:
  porte: hall
  script_cible: unlock_garde
  logement_id: log1
  confirme: true
```

| Champ | Requis | Note |
|---|---|---|
| `porte` | oui | Code de la porte, ex. `hall` |
| `script_cible` | oui | **Nom** de script (`unlock_garde`), jamais un `entity_id` |
| `logement_id` | non | Traçabilité |
| `confirme` | oui | Doit valoir `true` ; sinon refus tracé `confirmation_requise` |
| `source` | non | `manuel` (défaut) ou `automation` |
| `actor` | non | Qui demande, pour le journal |

Le service ne décide **pas** de l'autorisation : celle-ci est tranchée par v2
avant l'appel. Il ne réessaie jamais et ne duplique pas le cooldown, qui vit
dans le script de garde.

### Script de garde

`scripts/unlock_garde.yaml` est le modèle à installer dans `/config/scripts/`
de la box. Il porte la confirmation, le kill-switch, la fenêtre horaire, le
cooldown et le `button.press` matériel. C'est le **seul** endroit du projet où
un `entity_id` d'appareil apparaît.

### Événement signé

Chaque ouverture (exécutée, refusée ou échouée) produit un POST signé vers
`webhook_url` :

```
X-LCD-Signature: sha256=<hex>
X-LCD-Timestamp: <epoch secondes>
```

Le corps est `{type, site, porte, logement, outcome, reason, at}`. Sans
`webhook_url` ou `webhook_secret`, rien n'est envoyé : la porte s'ouvre quand
même, mais v2 n'en garde aucune trace.

## Dépannage

| Symptôme | Cause probable |
|---|---|
| `cannot_connect` à l'ajout | Adresse ou port faux, ou box hors du réseau WireGuard |
| `not_ready` à l'ajout | Passerelle joignable mais `boxes.yaml` vide / sans endpoints |
| Toutes les entités indisponibles | Le cycle de rafraîchissement échoue : voir le journal de l'intégration |
| `stale: true` qui persiste | Une des boxes ne répond pas : la donnée est réelle mais ancienne |
| Bouton qui refuse | `qui` vide dans les options |

## Limites connues

- La passerelle n'a pas encore d'authentification machine (ADR-008).
- Les apps HA ne sont pas fournies : la box cible est HAOS, mais rien dans
  cette tranche n'exige une app.
- Pas de calendrier ni de service d'écriture à champs pour l'instant.
