# Phase 1 — Data Model: Intercom Ring et portes

**Feature**: `007-intercom-ring-lcd` | **Date**: 2026-12-01 | **Spec**: [spec.md](./spec.md)

---

## 1. Vue d'ensemble

```
tenants
  └── sites            (1 box HA par site)
        ├── intercoms  (N appareils Ring par box, device_api_id)
        └── portes     (1 porte par unité d'autorisation ; intercom nullable)
              └── portes_logements  (N..N avec logements)
logements
  └── site_id (nullable, FK)
```

Le point clé : **`portes_logements` porte l'autorisation**, pas `portes`. C'est ce qui fait que la topologie est un remplissage de données et non un choix de schéma.

## 2. Tables

### `sites`

Une box Home Assistant déclarée par un tenant.

| Colonne | Type | Contrainte | Note |
|---|---|---|---|
| `id` | uuid | PK, default random | |
| `tenant_id` | uuid | not null, FK tenants on delete cascade | RLS |
| `code` | text | not null | stable, lisible (`site_santa_severa`) |
| `nom` | text | not null | |
| `box_id` | text | not null | clé lisible, unique par tenant |
| `base_url` | text | not null | HTTPS obligatoire (micro, R2/assumption A3) |
| `runtime` | text | not null, default `'ha'` | `ha` \| `moli` |
| `jeton_ref` | text | null | référence vault, **jamais** le jeton |
| `actif` | boolean | not null, default true | |
| `created_at` / `updated_at` | timestamptz | not null | |

Index : `unique (tenant_id, code)`, `unique (tenant_id, box_id)`.
Contrainte : `CHECK (base_url LIKE 'https://%')` — FR-001 et A3.

### `intercoms`

Un appareil Ring importé sur un site.

| Colonne | Type | Contrainte | Note |
|---|---|---|---|
| `id` | uuid | PK | |
| `tenant_id` | uuid | not null, FK tenants | RLS |
| `site_id` | uuid | not null, FK sites on delete cascade | |
| `device_api_id` | integer | not null | identité Ring (R1) |
| `kind` | text | not null | `audio` \| `video` |
| `libelle` | text | not null | `Intercom hall` |
| `compte_ring_ref` | text | null | référence vault du compte, pas de secret en base |
| `actif` | boolean | not null, default true | |
| `created_at` / `updated_at` | timestamptz | not null | |

Index : `unique (site_id, device_api_id)` — FR-005.
Contrainte : `CHECK (kind IN ('audio','video'))`.

### `portes`

L'unité d'autorisation et d'ouverture.

| Colonne | Type | Contrainte | Note |
|---|---|---|---|
| `id` | uuid | PK | |
| `tenant_id` | uuid | not null, FK tenants | RLS |
| `site_id` | uuid | not null, FK sites on delete cascade | |
| `intercom_id` | uuid | **null**, FK intercoms on delete set null | null = porte sans Ring (R10) |
| `code` | text | not null | `hall`, `log1_porte` |
| `type` | text | not null | `gache_immeuble` \| `gache_logement` \| `portail` |
| `script_cible` | text | not null | nom de script HA (`unlock_front`, `relais_shelly`) — **pas** un `entity_id` d'appareil |
| `guard_profile` | text | not null, default `'standard'` | `standard` \| `strict` \| `libre` — **indicatif** tant que RING T101 n'est pas fait (analyze C3) |
| `actif` | boolean | not null, default true | |
| `created_at` / `updated_at` | timestamptz | not null | |

Index : `unique (site_id, code)`.
Contrainte : `CHECK (intercom_id IS NOT NULL OR script_cible IS NOT NULL)`.

### `portes_logements`

L'autorisation. Une ligne = ce logement peut ouvrir cette porte.

| Colonne | Type | Contrainte | Note |
|---|---|---|---|
| `porte_id` | uuid | FK portes on delete cascade | PK composite |
| `logement_id` | uuid | FK logements on delete cascade | PK composite |
| `tenant_id` | uuid | not null | RLS, dénormalisé pour la politique |
| `created_at` | timestamptz | not null | |

PK : `(porte_id, logement_id)`.
Index : `(logement_id)` pour la lecture « portes de ce logement ».
**Invariant I1** : `portes_logements.tenant_id = portes.tenant_id = logements.tenant_id`. Porté par une contrainte de vérification applicative + test, car PostgreSQL ne peut pas exprimer un FK composite vers deux tables.

### `logements` (modification)

Ajout : `site_id uuid null, FK sites on delete set null`, index `(tenant_id, site_id)`.
Null = logement non rattaché, comportement actuel conservé. A4 (un logement, un site) est satisfait par la colonne unique.

## 3. Invariants

| # | Invariant | Porté par |
|---|---|---|
| I1 | Une association porte↔logement n'enjambe jamais deux tenants | vérification applicative + test d'intégration |
| I2 | `device_api_id` unique par site | index unique |
| I3 | `base_url` toujours HTTPS | CHECK |
| I4 | Aucun jeton lisible en base | `jeton_ref` uniquement + test qui grep le schéma |
| I5 | Une porte peut n'avoir aucun logement | pas de contrainte, signalée « inutilisée » |
| I6 | Supprimer un logement supprime ses autorisations, jamais la porte | `on delete cascade` sur `portes_logements` seul |
| I7 | Un `entity_id` HA n'apparaît dans aucune colonne | revue + test de contrat SC-004 |

## 4. Résolution : quel couple autorise quoi

La requête unique qui sert FR-006, FR-008 et C2 du plan :

```sql
SELECT p.id, p.code, p.type, p.script_cible, p.guard_profile,
       s.box_id, s.base_url,
       i.device_api_id
FROM portes p
JOIN sites s        ON s.id = p.site_id
LEFT JOIN intercoms i ON i.id = p.intercom_id
JOIN portes_logements pl ON pl.porte_id = p.id
WHERE p.tenant_id = $1
  AND p.actif
  AND pl.logement_id = $2
  AND p.id = $3;
```

Zéro ligne = refus `non_autorise` **avant** tout appel réseau (FR-008). La RLS garantit `$1` ; le `JOIN portes_logements` garantit l'autorisation ; le `WHERE p.id = $3` empêche une porte autorisée pour un logement d'être utilisée pour un autre.

## 5. Transitions d'ouverture

```
demandé
  ├─ couple non résolu ......... refusé  (reason: non_autorise | porte_inconnue)
  ├─ porte inactive ............ refusé  (reason: porte_inactive)
  ├─ box injoignable ........... échoué  (reason: box_injoignable)
  └─ résolu → appel RuntimeBox
        ├─ succès .............. exécuté (reason: "")
        └─ refus HA ............ refusé  (reason: garde_refusee | cooldown_active)
```

Chaque branche écrit **exactement une** ligne `audit_logs` (FR-012). Aucune branche ne réessaie (FR-011).

## 6. Motifs de refus (vocabulaire fermé)

| Motif | Sens | Origine |
|---|---|---|
| `non_autorise` | le logement n'est pas associé à cette porte | LCD, avant réseau |
| `porte_inconnue` | la porte n'existe pas ou est inactive | LCD |
| `box_injoignable` | ni la table `sites` ni le repli env ne résolvent la box | LCD |
| `cooldown_active` | le garde-fou HA refuse la cadence | HA (remonté tel quel) |
| `garde_refusee` | kill-switch off, hors fenêtre, ou autre refus HA | HA |
| `confirmation_requise` | l'appel n'a pas confirmé l'action | LCD |

**Règle** : ce vocabulaire est fermé. Un motif inconnu venant de HA devient `garde_refusee` avec le texte d'origine en `payload.erreur`.

## 7. Ce que le modèle ne contient pas

- Aucun `entity_id`, aucun `device_id` HA : seulement `script_cible` (nom logique) et `device_api_id` (entier Ring).
- Aucun jeton, aucun secret : uniquement des références vault.
- Aucune notion de « assistant conversationnel » : elle reste en HA, préfixée par logement (`voix.yaml`) et n'intervient pas dans l'ouverture.
- Aucun cooldown, aucune fenêtre horaire : ces valeurs vivent dans le garde-fou HA et ne sont pas recopiées ici, sous peine de divergence.

## 8. Limite connue sur `guard_profile`

`guard_profile` exprime une **intention** par porte. Il n'a aujourd'hui **aucun effet** : `research.md` R8 constate que les entités de politique RING (`input_boolean.auto_unlock_enabled`, `input_number.unlock_cooldown_seconds`, `input_datetime.auto_unlock_window_*`) sont globales et non préfixées par porte. Deux portes de profils différents partagent donc le même cooldown.

Il devient effectif quand la tâche `T101` du dépôt RING (préfixation des entités de politique) est faite. Tant qu'elle ne l'est pas, l'UI doit afficher le profil comme « indicatif » et ne pas laisser croire à une isolation par porte. Voir `analyze.md` C3.
