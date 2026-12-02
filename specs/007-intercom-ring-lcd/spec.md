# Feature Specification: Intercom Ring et portes — appairage logement / box / porte

```text
Statut : BROUILLON — à valider avant plan
Propriétaire : fondateur
Dernière vérification : 2026-12-01
Remplace / remplacé par : —
Source de vérité : specs/007-intercom-ring-lcd/spec.md
```

**Feature Branch**: `007-intercom-ring-lcd`

**Created**: 2026-12-01

**Status**: Draft — 6 histoires priorisées. Aucune dépendance à l'infrastructure de production : la conception se fait ici, l'exécution attend la box.

**Input**: Demande du 2026-12-01 : « Et s'il faut modifier à la fois le LCD et le Ring, ou les deux, pour qu'ils puissent interagir ensemble, nous le ferons. Le LCD doit savoir quel assistant correspond à quel logement, quel Ring il contient, et ainsi je pourrai le commander de la façon appropriée. » Puis : « Ring Intercom il y a déjà un dépôt local pour faire ça. Portée : un Ring par site, ou un Ring par porte de logement ? LCD on doit pouvoir gérer les deux. » Sources examinées : `github.com/jul-ienfr/RING` (clone `main`, commit `f2951cd`), `github.com/SysriX/ring_intercom_talk_ha_integration` (v0.1.0, commit `f6a7cae`), `github.com/SysriX/ring_intercom_talk_ha_card` (v1.0.0), `github.com/cmos486/ring-intercom-video` (v0.6.0b4).

## 1. Contexte et problème

Un intercom Ring est un équipement d'immeuble ou de logement qui permet de voir, parler et ouvrir une porte. Le dépôt RING en livre la politique d'ouverture en YAML Home Assistant ; l'intégration SysriX en livre le talk bidirectionnel. Aucun des deux ne sait à quel **logement** ni à quelle **box** il appartient : RING code `front` en dur et des entités globales uniques, SysriX nomme ses entités d'après un nom d'appareil allemand.

Côté LCD, V2 ne connaît aujourd'hui **aucune** box : `BOX_RUNTIME_CONFIG` est une variable d'environnement globale (JSON `{boxId: {baseUrl, token}}`), `/api/box/heartbeat` valide un `BOX_TOKEN` unique, et le port `RuntimeBox` (`v2/src/application/ports/runtime-box.ts`) n'est instancié nulle part hors de ses tests. `custom/logements.yaml` ne contient aucune clé `runtime:`, aucun site, aucune porte. Il n'existe donc aujourd'hui aucun rattachement logement → assistant → appareil → porte.

**Le problème** : sans ce rattachement, LCD ne peut pas commander la porte du bon logement, ne peut pas cloisonner l'audit par tenant, et ne peut pas distinguer deux topologies pourtant légitimes — un intercom de hall partagé par plusieurs logements, ou un intercom par logement.

**Ce qui n'est pas le problème** : le talk (résolu par SysriX), la politique de garde (résolue par RING), et le choix du matériel (Ring / Shelly Uni / Nuki Opener). Les trois sont hors périmètre de cette spec ; seuls les points d'accroche le sont.

## 2. Décisions structurantes

| # | Décision | Raison |
|---|---|---|
| D1 | Trois niveaux : **site** (une box HA) ⊃ **intercom** (un appareil) ⊃ **porte** (une unité d'autorisation) | Un intercom est de l'équipement ; une porte est ce qu'on autorise. Confondre les deux interdit le hall partagé. |
| D2 | Porte ↔ logement en **many-to-many** | Une porte de hall sert N logements ; un logement peut avoir hall + porte d'appartement. |
| D3 | L'identité d'un intercom est `device_api_id` (entier Ring), **jamais** son `entity_id` | L'intégration SysriX nomme ses entités d'après `device.name`, en allemand, sans `device_info` : tout renommage casserait un mapping par nom. |
| D4 | Aucun `entity_id` HA ne descend dans V2 | Principe déjà posé dans `custom/runtime-box/README.md` : objet logique `logX_objet`, traduction par mapping versionnée, refus local hors mapping. |
| D5 | La topologie n'est pas un choix de code, c'est un remplissage de tables | Les deux portées demandées deviennent deux jeux de lignes ; aucune branche conditionnelle. |
| D6 | Une seule porte d'ouverture, côté HA, quelle que soit la topologie | Le garde-fou de RING (`script.unlock_front`) reste le seul chemin ; la carte SysriX ne doit jamais pointer un `button.` Ring direct. |

## 3. User Scenarios & Testing

### User Story 1 - Déclarer un site et son assistant (Priority: P1)

L'hôte enregistre une box Home Assistant pour un site (adresse, jeton), puis voit son état en ligne depuis LCD.

**Why this priority**: sans site ni box enregistrée, aucune autre histoire n'a de point d'ancrage. C'est le socle.

**Independent Test**: créer un site avec sa box, vérifier que la lecture d'état renvoie `enLigne: true` contre une box factice locale, et `false` quand elle est éteinte. Aucune autre histoire n'est nécessaire.

**Acceptance Scenarios**:

1. **Given** un tenant sans site, **When** l'hôte crée un site avec `box_id`, `base_url` HTTPS et un jeton, **Then** le site apparaît dans sa liste et son état est lu sans erreur.
2. **Given** un site existant, **When** l'hôte remplace le jeton, **Then** l'ancien jeton ne permet plus aucun appel et le nouveau oui.
3. **Given** deux tenants avec chacun un site, **When** le tenant A lit ses sites, **Then** il ne voit jamais le site du tenant B.

### User Story 2 - Déclarer un intercom et ses portes (Priority: P1)

L'hôte enregistre l'intercom Ring d'un site (identifiant d'appareil, modèle audio ou vidéo) et les portes qu'il commande.

**Why this priority**: c'est le cœur de la demande — « quel Ring contient ce logement ». Sans lui, aucune commande n'est adressable.

**Independent Test**: enregistrer un intercom audio avec une porte `hall`, vérifier que la porte apparaît dans le logement choisi et que la commande de test atteint le script HA attendu.

**Acceptance Scenarios**:

1. **Given** un site avec une box joignable, **When** l'hôte déclare un intercom `device_api_id: 12345`, `kind: audio`, **Then** l'intercom est rattaché au site et visible dans l'inventaire.
2. **Given** un intercom déclaré, **When** l'hôte crée une porte `hall` sur cet intercom, **Then** la porte existe et peut être associée à des logements.
3. **Given** un `device_api_id` déjà déclaré sur le même site, **When** l'hôte tente un doublon, **Then** la création est refusée avec un message explicite.
4. **Given** un intercom `kind: audio`, **When** l'interface affiche ses capacités, **Then** la vidéo et le snapshot sont annoncés indisponibles — pas masqués silencieusement.

### User Story 3 - Associer une porte à plusieurs logements (Priority: P1)

L'hôte associe la porte de hall aux logements log1 et log2 ; chaque hôte de logement voit la porte et peut l'ouvrir, sans voir celle de l'autre.

**Why this priority**: c'est la topologie « un Ring par site » demandée. Sans elle, le hall partagé est impossible.

**Independent Test**: associer une porte à deux logements, se connecter en tant qu'hôte de chacun, vérifier que la porte apparaît dans les deux et qu'un troisième logement non associé ne la voit pas.

**Acceptance Scenarios**:

1. **Given** une porte `hall` sur un intercom de site, **When** l'hôte associe `log1` et `log2`, **Then** les deux logements listent la porte.
2. **Given** la même porte associée à `log1` seul, **When** l'hôte de `log2` ouvre son dashboard, **Then** la porte n'est ni visible ni commandable.
3. **Given** la même porte associée à `log1` seulement, **When** son hôte tente d'ouvrir via l'API, **Then** la requête est refusée côté serveur — pas seulement masquée côté UI.

### User Story 4 - Ouvrir une porte depuis LCD, avec audit (Priority: P1)

L'hôte autorisé ouvre la porte de hall depuis la fiche logement ; l'ouverture est enregistrée avec qui, quelle porte, quel logement, et l'issue.

**Why this priority**: c'est la raison d'être du rattachement. Une commande qui ne laisse pas de trace n'est pas défendable en conciergerie.

**Independent Test**: déclencher une ouverture depuis l'API contre une box factice, vérifier l'appel `script.unlock_front` reçu avec la bonne porte et l'audit écrit dans `audit_logs`.

**Acceptance Scenarios**:

1. **Given** un hôte autorisé sur la porte, **When** il demande l'ouverture avec confirmation, **Then** LCD appelle le service HA de la porte et enregistre `action: porte.ouverture`, `cible: <porte>`, `ref: <logement>`.
2. **Given** un hôte qui a déjà ouvert il y a 10 s et un cooldown de 30 s, **When** il redemande, **Then** le refus est enregistré avec `payload.reason: cooldown_active` et la porte ne bouge pas.
3. **Given** un appel à une porte non autorisée pour ce logement, **When** la requête arrive, **Then** elle est refusée avant tout appel réseau et l'audit porte `payload.reason: non_autorise`.
4. **Given** une box injoignable, **When** l'ouverture est demandée, **Then** l'échec est enregistré et signalé, sans nouvel essai automatique.

### User Story 5 - Un Ring par logement (Priority: P2)

Deux logements ont chacun leur propre intercom ; l'hôte de chaque logement voit le sien et seulement le sien.

**Why this priority**: c'est la seconde topologie demandée. Elle tombe naturellement du modèle (D5) mais elle a ses propres acceptations.

**Independent Test**: deux intercoms, deux portes, une association chacune ; vérifier la visibilité croisée nulle.

**Acceptance Scenarios**:

1. **Given** deux intercoms sur le même site et deux portes distinctes, **When** `log1` est associé à `log1_porte` et `log2` à `log2_porte`, **Then** chaque dashboard ne montre que sa porte.
2. **Given** ce même site, **When** on compte les portes visibles pour `log1`, **Then** le total est 1 — ni 0 ni 2.
3. **Given** un site où cohabitent un hall partagé et deux portes d'appartement, **When** l'hôte de `log1` ouvre son dashboard, **Then** il voit exactement 2 portes (`hall` + `log1_porte`).

### User Story 6 - Ouvrir une porte de hall sans Ring (Priority: P3)

L'hôte déclare une porte commandée par un Shelly Uni ou un Nuki Opener ; le reste de la chaîne est identique.

**Why this priority**: le matériel n'est pas tranché. La spec doit garantir que le modèle « porte » survit à ce choix, mais rien ne presse.

**Independent Test**: déclarer une porte `type: gache_shelly` avec un `guard_profile` différent, vérifier que la résolution et l'audit fonctionnent comme pour Ring.

> **Limite assumée** : `guard_profile` est aujourd'hui **indicatif**. Le garde-fou RING utilise des entités globales, non préfixées par porte (`research.md` R8) ; deux profils différents ne produisent donc pas encore deux cooldowns. Il devient effectif avec la tâche `T101` côté RING. Voir `analyze.md` C3.

**Acceptance Scenarios**:

1. **Given** un site sans Ring, **When** l'hôte crée une porte `type: gache_immeuble` pointant un script HA de relais, **Then** l'ouverture passe par le même chemin d'audit et les mêmes contrôles d'autorisation.
2. **Given** une porte dont l'`integration` est inconnue, **When** l'hôte l'enregistre, **Then** le formulaire refuse avec la liste des valeurs acceptées.

### Edge Cases

- Une box déclarée pour deux sites : refusé (un `box_id` = un site actif).
- Un logement supprimé alors qu'il est associé à des portes : associations supprimées en cascade, portes conservées, action journalisée.
- Un intercom déplacé d'un site à un autre : les portes qui le référencent suivent, l'audit historique reste au site d'origine.
- Une porte associée à zéro logement : conservée mais signalée « inutilisée » dans l'inventaire, jamais supprimée automatiquement.
- Deux ouvertures simultanées sur la même porte : la seconde est refusée par le garde-fou HA (cooldown), LCD ne la réémet pas.
- Un jeton de box révoqué pendant une opération : l'échec est enregistré avec `reason: box_injoignable`, aucun secret n'apparaît dans l'audit.
- Le tenant change de box (migration de site) : les `box_id` restent stables, seuls `base_url` et jeton changent.

## 4. Requirements

### Functional Requirements

**Rattachement et inventaire**

- **FR-001**: Le système DOIT permettre de déclarer un site rattaché à un tenant, avec un identifiant de box, une URL HTTPS et un jeton.
- **FR-002**: Le système DOIT permettre de déclarer, pour un site, un ou plusieurs intercoms identifiés par `device_api_id`, avec leur modèle (`audio` | `video`) et leur libellé.
- **FR-003**: Le système DOIT permettre de déclarer, pour un intercom, une ou plusieurs portes, chacune avec un code, un type et un profil de garde.
- **FR-004**: Le système DOIT permettre d'associer une porte à zéro, un ou plusieurs logements du même tenant (relation N..N).
- **FR-005**: Le système DOIT refuser deux intercoms au même `device_api_id` sur un même site.
- **FR-006**: Le système DOIT exposer, pour un logement donné, l'ensemble exact des portes autorisées, et seulement celui-là.

**Commande**

- **FR-007**: Le système DOIT exposer une opération d'ouverture adressée par `(logement_id, porte_id)`, jamais par `entity_id`.
- **FR-008**: L'opération DOIT refuser toute demande dont le couple logement/porte n'existe pas ou n'est pas autorisé, avant tout appel réseau.
- **FR-009**: L'opération DOIT convertir `(porte_id, logement_id)` en un objet logique `logX_ouvrir_<porte>` et le résoudre via la configuration de la box du site.
- **FR-010**: Le refus ou l'échec DOIT être retourné à l'appelant avec un motif distinct : `non_autorise`, `box_injoignable`, `cooldown_active`, `porte_inconnue`, `garde_refusee`.
- **FR-011**: Le système NE DOIT PAS réémettre automatiquement une ouverture en cas d'échec réseau (une écriture sans clé d'idempotence peut avoir abouti).

**Audit**

- **FR-012**: Le système DOIT enregistrer toute demande d'ouverture — acceptée, refusée ou échouée — dans `audit_logs` avec `qui`, `action`, `cible` (porte), `ref` (logement), et un `payload` portant `outcome` et `reason`.
- **FR-013**: L'audit DOIT être cloisonné par `tenant_id` et survivre à 30 jours minimum.
- **FR-014**: Le système DOIT permettre de recevoir un événement d'ouverture émis par la box (webhook signé) pour enregistrer ce que LCD n'a pas initié.

**Cloisonnement**

- **FR-015**: Toute lecture ou commande DOIT vérifier le `tenant_id` de session avant d'atteindre la box ; aucun appel inter-tenant n'est possible même avec un `box_id` valide.
- **FR-016**: Le jeton d'une box NE DOIT JAMAIS être renvoyé par une API de lecture, ni apparaître dans l'audit ou un journal applicatif.

**Configuration**

- **FR-017**: Le rattachement box → site DOIT vivre en base, et `BOX_RUNTIME_CONFIG` / `BOX_TOKEN` globaux DOIVENT devenir des valeurs de repli transitoires, pas la source de vérité.
- **FR-018**: Le système DOIT exposer l'inventaire site → intercom → porte → logements en lecture, filtrable par logement.

### Key Entities

- **Site** : une box Home Assistant déclarée par un tenant. Attributs : `box_id` (stable, lisible), `base_url` (HTTPS), `runtime` (`ha` | `moli`). Le jeton est au vault, référencé ici.
- **Intercom** : un appareil Ring importé sur un site. Attributs : `device_api_id` (entier, identité), `kind` (`audio` | `video`), `libelle`. Appartient à un site.
- **Porte** : l'unité qu'on autorise et qu'on ouvre. Attributs : `code`, `type`, `guard_profile`. Appartient à un intercom, ou directement au site si l'équipement n'est pas un Ring.
- **PorteLogement** : l'autorisation. Clé composite `(porte_id, logement_id)`. Porte la réponse à « ce logement peut-il ouvrir cette porte ».

## 5. Contrats d'accroche avec les dépôts externes

Ces points ne sont pas des exigences de LCD mais des conditions d'intégration, à vérifier côté HA.

| Source | Attendu | État constaté |
|---|---|---|
| `RING` | Un service d'entrée unique paramétré par porte et appelant `script.unlock_front` | Absent : `door_key: "front"` en dur (`ha/scripts/unlock_guarded.yaml:307`), entités globales non préfixées, `<DOOR_BUTTON>` non résolu |
| `RING` | Émission d'un événement d'ouverture exploitable par FR-014 | Absent : `input_text.last_unlock_record` + event HA uniquement |
| `SysriX talk` | N intercoms sur une box | Présent : `find_intercoms()` + `SessionTracker` par `device_api_id` |
| `SysriX talk` | `device_id` exposé pour l'appairage | Présent en attribut de `camera.<...>_gegensprechen` |
| `SysriX talk` | Refus d'une 2ᵉ session, libération < 60 s | Absent : `SessionTracker.add()` ne refuse pas, `keep_alive_timeout=None` |
| `SysriX card` | `tuer_action` contraint à un script gardé | Non contraint par la carte : accepte `button.` / `lock.` / tout service |

## 6. Success Criteria

### Measurable Outcomes

- **SC-001**: Un hôte enregistre un site, un intercom et une porte en moins de 5 minutes, sans éditer de YAML.
- **SC-002**: Sur une porte associée à 2 logements, chaque hôte voit exactement 1 porte et ne peut pas en commander une autre — mesuré par test d'autorisation serveur, pas par inspection d'UI.
- **SC-003**: 100 % des demandes d'ouverture produisent une ligne d'audit, y compris les refus, vérifié par échantillon de 20 cas couvrant les 5 motifs.
- **SC-004**: Aucun `entity_id` HA n'apparaît dans une réponse d'API LCD ni dans un fichier de configuration V2.
- **SC-005**: Le même jeu de tables sert les deux topologies sans branche conditionnelle : prouvé par deux jeux de données de test et un seul chemin de code.
- **SC-006**: Zéro appel inter-tenant possible : test avec deux tenants et deux `box_id` valides, échange croisé refusé.
- **SC-007**: Ajouter un troisième logement à une porte de hall existante ne demande aucune modification de code.

## 7. Out of Scope

- Le talk bidirectionnel lui-même : fourni par `SysriX/ring_intercom_talk_ha_integration`.
- La politique de garde (kill-switch, cooldown, fenêtre horaire) : fournie par `RING`, appelée mais non réimplémentée.
- Le choix du matériel (Ring vs Shelly Uni vs Nuki Opener) : la spec garantit seulement que le modèle « porte » survit aux trois.
- L'installation de Home Assistant sur la box : hors périmètre V2.
- La mise derrière TLS/Caddy de HA : prérequis d'exécution, traité dans 005 (mise en production).
- Le snapshot vidéo : indisponible sur HA ≥ 2026.10 (limitation amont documentée par RING, R14).

## 8. Assumptions

- A1 : une box HA peut servir plusieurs logements d'un même tenant.
- A2 : le `device_api_id` d'un intercom Ring est stable dans le temps et ne change pas lors d'un re-pairing.
- A3 : `base_url` d'une box est joignable en HTTPS depuis V2 (micro obligatoire, cf. SysriX README).
- A4 : un logement appartient à un seul site à la fois.
- A5 : les jetons de box sont gérés par le vault, hors dépôt (règle LCD existante : aucun secret dans Git).
