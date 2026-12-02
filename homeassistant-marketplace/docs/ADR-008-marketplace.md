# ADR-008 — Marketplace Home Assistant pour LCD

```text
Statut : PROPOSÉ (à contresigner)
Date : 2026-12-01
Propriétaire : fondateur
Portée : distribution de la partie Home Assistant de LCD (box logN)
Remplace / remplacé par : —
Suppléments : ADR-007 (runtime pluggable HA|Moli), §20.4 (contrat runtime)
```

## Contexte

LCD livre aujourd'hui la partie Home Assistant sous forme de **packages YAML**
(`homeassistant/packages/logN/`) et de **blueprints locaux**
(`homeassistant/blueprints/automation/location/`). Ces fichiers sont copiés à la
main dans `/config` de la box. Il n'existe aucun mécanisme d'installation, de
version et de mise à jour.

Trois faits ont changé depuis l'écriture du plan initial :

1. **HA 2026.11 a intégré HACS sous le nom « Marketplace »**
   (`Settings > Marketplace`, intégration core `marketplace`). HACS n'est plus
   installable : HA bloque l'intégration personnalisée à partir de 2026.11. Le
   catalogue, `hacs.json`, la structure de dossiers et la HACS action restent
   identiques.
2. **Depuis le 2026-12-01, HA n'accepte plus de nouvelle intégration dans Core**
   (`contributors.home-assistant.io`, billet du 2026-12-01). Une intégration
   neuve naît dans le Marketplace.
3. La box cible est une **VM HAOS sous Proxmox** (P1-1). Le Supervisor y est
   disponible, donc le magasin d'**Apps** l'est aussi — mais **pas** en lab, où
   HA tourne en conteneur simple (`lab/docker-compose.yml`).

## Décision

### 1. Deux dépôts, jamais un seul

| Dépôt | Contenu | Consommé par |
|---|---|---|
| `lcd-ha-marketplace` | `custom_components/lcd/` uniquement | Marketplace (HA ≥ 2026.11) |
| `lcd-ha-apps` | `repository.yaml` + apps | magasin d'Apps (HAOS/Supervised seulement) |

Le Marketplace **refuse** un dépôt qui contient des apps. Ce n'est pas une
convention de style : c'est un refus à l'installation. Les deux artefacts ne
peuvent donc pas cohabiter.

Ce dépôt-ci correspond au premier : `homeassistant-marketplace/`.

### 2. Intégration d'abord, app seulement si nécessaire

L'intégration `lcd` expose le parc en entités HA et les écritures allowlistées
en boutons. C'est la surface utile.

Une app n'est justifiée que si un composant LCD doit **tourner sur la box**
(passerelle locale, cache, UI en panneau latéral). Ce n'est pas le cas
aujourd'hui : la passerelle tourne sur le VPS du parc. L'app reste donc
**hors périmètre immédiat** et son dépôt n'est pas créé dans cette tranche.

### 3. Blueprints : import par URL, pas de store

Les blueprints ne sont **pas** dans le Marketplace. HA les importe depuis une
URL et mémorise cette URL dans `source_url`. Mise à jour = « Réimporter le
blueprint ». Pas d'entité de mise à jour, aucune notification de version.

Conséquence assumée : les blueprints LCD vivent dans
`homeassistant-marketplace/blueprints/automation/lcd/` et s'importent par URL
brute GitHub. Un utilisateur qui ne réimporte pas garde l'ancienne version —
c'est le comportement de HA, pas un défaut de notre livraison.

### 4. Lecture par défaut, écriture explicitement activée

L'intégration est **lecture seule** à l'installation : capteurs et capteurs
binaires. Les boutons d'action existent mais sont **désactivés dans le registre
HA** (`entity_registry_enabled_default = False`). Personne ne relaie une
écriture vers un moteur sans l'avoir activée exprès.

### 5. `qui` humain obligatoire, aucun compte machine inventé

La passerelle `POST /v1/action` exige un `qui` correspondant à un **compte
humain** de `custom/acces.yaml` ; elle refuse `auto`, `llm`, `jev`, `moteur-*`
et les inconnus en `400/403`. Une automatisation HA n'est pas une personne.

L'intégration ne crée donc **pas** de compte machine de complaisance. Le champ
`qui` se renseigne dans les options ; sans lui, le bouton refuse de partir avec
un message explicite. Le journal de la passerelle garde sa valeur de preuve.

### 6. Contrat inchangé

L'intégration parle **uniquement** aux routes existantes de la passerelle :
`/health`, `/ready`, `/api/apercu-parc`, `/api/apercu`, `/etat-parc`,
`/v1/action`. Aucun accès direct aux moteurs `8090-8100`, à HA `:8123` d'une
autre box, ni aux entités d'un logement hors périmètre. La passerelle reste
seule juge du RBAC, de l'idempotence et du journal.

## Écart ouvert, à trancher

**La passerelle n'expose aucune authentification machine.** Elle est protégée
en amont par Authelia et le réseau WireGuard (`custom/passerelle-parc/Caddyfile`),
mais un appelant qui atteint `:8443` directement n'est pas authentifié par la
passerelle elle-même.

L'intégration envoie `Authorization: Bearer <token>` quand un jeton est
configuré. Aujourd'hui la passerelle **ignore** cet en-tête. Trois suites
possibles, à trancher avant toute box réelle hors lab :

| Option | Effet | Coût |
|---|---|---|
| **A. Jeton machine dédié** (recommandé) | La passerelle accepte un jeton de service en lecture, journalisé comme compte machine, sans droit d'écriture (`/v1/action` reste humain) | ~1 jour passerelle + tests |
| B. Réseau seul | On assume que WireGuard + pare-feu suffisent ; le jeton reste décoratif | 0 jour, risque assumé |
| C. mTLS | Certificat client par box (G3 déjà prévu au Caddyfile) | plusieurs jours, dépend de step-ca |

Tant que ce point n'est pas tranché, l'intégration fonctionne en lab sans
jeton, et **ne doit pas** être exposée hors d'un réseau de confiance.

## Conséquences

- `homeassistant/packages/logN/` et `homeassistant/blueprints/` restent la
  source de référence V1, non supprimés (règle AGENTS.md). Le nouveau dossier
  `homeassistant-marketplace/` ne les remplace pas : il livre la **distribution**.
- Un changement de domaine (`lcd`) après la première release casserait toutes
  les entités. Le domaine est figé ici et vérifié libre dans Core.
- Chaque release = un tag GitHub dont la version égale `version` du manifeste.
  Une mise à jour d'intégration déclenche un redémarrage HA : sur une box qui
  gère des serrures, la mise à jour se planifie.
- Les appels Marketplace « Critical » peuvent désinstaller un dépôt et
  redémarrer HA : le catalogue a un pouvoir de retrait unilatéral. Accepté,
  c'est le prix du store.
