# Data Model: Comblement des divergences 2026-12

```text
Statut : MODÈLE — proposé
Dernière vérification : 2026-12-05
Source : specs/009-comblement-divergences/spec.md
Migrations : additives, expand/backfill/contract, jamais de DROP avant la fin de vague
```

## 1. Principes

- `tenant_id` sur toute table métier, RLS activée, `withTenant()` pour les lectures/écritures.
- Clés d'idempotence stables pour paiement, caution, webhook, import, avis.
- Aucune donnée personnelle inutile ; les médias WhatsApp sont stockés par référence, pas en base.
- Les montants sont des entiers en centimes (`integer`), jamais des flottants.
- Les dates métier sont `date` (AAAA-MM-JJ) ; les horodatages sont `timestamptz`.

## 2. Tables existantes étendues

### `reservations`

| Colonne | Type | Changement | Note |
|---|---|---|---|
| `mode_reservation` | text | ADD, default `instant` après backfill | `instant` pour les nouveaux logements ; `demande` pour l'existant |
| `import_source` | text | ADD, nullable | `airbnb`, `csv`, `manuel` |
| `test` | boolean | ADD, default false | réservation test d'onboarding |
| `echeancier_id` | uuid | ADD, nullable | lien vers l'échéancier créé |

Index : `(tenant_id, mode_reservation)`, `(tenant_id, test)`.

### `echeances_paiement`

| Colonne | Type | Changement | Note |
|---|---|---|---|
| `type` | text | existe | `acompte`, `solde`, `caution` |
| `exigible_le` | date | existe | |
| `statut` | text | existe | `a_payer`, `paye`, `annule` |
| `paiement_id` | uuid | ADD, nullable | dernier paiement lié |
| `lien_paiement` | text | ADD, nullable | URL Stripe si session ouverte |

Index : `(tenant_id, statut, exigible_le)`, unique `(tenant_id, reservation_id, type)` si une seule échéance par type.

### `paiements`

| Colonne | Type | Changement | Note |
|---|---|---|---|
| `provider` | text | existe | `stripe` |
| `provider_id` | text | existe | `pi_...` ou `cs_...` |
| `type` | text | ADD, default `paiement` | `paiement`, `remboursement`, `capture` |
| `rembourse_de` | uuid | ADD, nullable | lien vers le paiement remboursé |
| `motif` | text | ADD, nullable | remboursement/capture |

Index : unique `(tenant_id, provider_id)` ; `(tenant_id, reservation_id)`.

### `cautions`

| Colonne | Type | Changement | Note |
|---|---|---|---|
| `mode` | text | existe | `virement`, `empreinte` |
| `empreinte_id` | text | existe | `pi_...` |
| `empreinte_statut` | text | existe | `requires_capture`, `succeeded`, `canceled` |
| `montant_capture_centimes` | integer | existe | |
| `motif_retention` | text | existe | |
| `expire_le` | timestamptz | ADD, nullable | expiration de l'autorisation |
| `capture_le` | timestamptz | ADD, nullable | date de capture |
| `mode_autorisation` | text | ADD, default `standard` | `standard`, `etendue` |
| `renouvelee_le` | timestamptz | ADD, nullable | dernière reprise J-30/J-7 |

Index : `(tenant_id, reservation_id)`, `(tenant_id, empreinte_id)`.

### `canaux`

| Colonne | Type | Changement | Note |
|---|---|---|---|
| `prix_mode` | text | ADD, default `base` | `base`, `fixe`, `pourcentage` |
| `prix_valeur` | integer | ADD, default 0 | centimes ou pourcentage (base 10000) |
| `rate_plan_id` | text | existe (`externalRatePlanId`) | |

Index : `(tenant_id, logement_id, code)`.

### `avis`

| Colonne | Type | Changement | Note |
|---|---|---|---|
| `source` | text | ADD, default `interne` | `interne`, `airbnb`, `booking`, `vrbo`, `google` |
| `external_id` | text | ADD, nullable | identifiant du canal |
| `date_externe` | date | ADD, nullable | date de l'avis source |
| `reponse` | text | ADD, nullable | réponse de l'hôte |
| `repond_le` | timestamptz | ADD, nullable | |

Index : unique `(tenant_id, source, external_id)` où `external_id` non nul ; `(tenant_id, logement_id, source)`.

### `fils_voyageur`

| Colonne | Type | Changement | Note |
|---|---|---|---|
| `dernier_entrant_le` | timestamptz | ADD, nullable | fenêtre 24 h WhatsApp |
| `canaux` | text[] | ADD, default `{}` | `email`, `sms`, `whatsapp`, `ota` |
| `optout` | jsonb | existe | par canal |

Index : `(tenant_id, dernier_entrant_le)`.

### `guide_contenus`

| Colonne | Type | Changement | Note |
|---|---|---|---|
| `section` | text | existe | 5 sections ; ajouter `recommandations` |
| `langue` | text | existe | 6 langues |
| `titre` | text | existe | |
| `corps` | text | existe | |
| `ordre` | integer | ADD, default 0 | ordre d'affichage |

### `lieux_tourisme`

| Colonne | Type | Changement | Note |
|---|---|---|---|
| `categorie` | text | existe | |
| `nom`, `adresse`, `description`, `lien` | text | existe | |
| `visible_guide` | boolean | ADD, default false | affichage dans le guide |

## 3. Nouvelles tables

### `saisons`

```sql
id uuid pk
tenant_id uuid not null references tenants(id)
nom text not null
debut date not null
fin date not null
multiplicateur_bp integer not null  -- base 10000, 12000 = +20 %
priorite integer not null default 100
created_at, updated_at timestamptz
unique (tenant_id, nom)
index (tenant_id, debut, fin)
```

Règle : une date ne peut appartenir qu'à une saison active ; chevauchement refusé par contrainte applicative et test.

### `regles_last_minute`

```sql
id uuid pk
tenant_id uuid not null
logement_id uuid not null references logements(id)
jours_avant integer not null check (jours_avant between 1 and 60)
remise_bp integer not null check (remise_bp between 0 and 9000)
occupation_max_bp integer null check (occupation_max_bp between 0 and 10000)
plancher_centimes integer null
actif boolean not null default true
unique (tenant_id, logement_id, jours_avant)
```

### `gap_nights`

```sql
id uuid pk
tenant_id uuid not null
logement_id uuid not null
date date not null
prix_centimes integer null
actif boolean not null default true
unique (tenant_id, logement_id, date)
```

Le buffer ménage reste prioritaire : une gap night qui chevauche un buffer est refusée.

### `messages_canal`

```sql
id uuid pk
tenant_id uuid not null
fil_id uuid not null references fils_voyageur(id)
canal text not null  -- whatsapp, ota, email, sms
direction text not null  -- entrant, sortant
external_id text null
corps text not null
media_url text null
statut text not null  -- recu, envoye, echec
erreur text null
envoye_le timestamptz null
created_at timestamptz
unique (tenant_id, canal, external_id) where external_id is not null
index (tenant_id, fil_id, created_at)
```

### `avis_externes` (option A : table séparée)

Si l'on préfère ne pas toucher `avis` :

```sql
id uuid pk
tenant_id uuid not null
logement_id uuid not null
source text not null
external_id text not null
note integer not null check (note between 1 and 5)
texte text not null default ''
date_externe date null
reponse text null
repond_le timestamptz null
unique (tenant_id, source, external_id)
```

Recommandation : étendre `avis` plutôt que dupliquer ; `avis_externes` reste une alternative si la migration est risquée.

### `demandes_avis`

```sql
id uuid pk
tenant_id uuid not null
reservation_id uuid not null
due_le date not null
canal text not null
statut text not null  -- a_envoyer, envoye, ignore
envoye_le timestamptz null
unique (tenant_id, reservation_id, due_le)
```

### `widget_configs`

```sql
id uuid pk
tenant_id uuid not null unique
mode text not null default 'iframe'  -- iframe, button, floating
theme text not null default 'light'
libelle text null
hauteur integer null
actif boolean not null default true
```

### `push_subscriptions`

```sql
id uuid pk
tenant_id uuid not null
utilisateur_id uuid not null
endpoint text not null
p256dh text not null
auth text not null
user_agent text null
created_at timestamptz
unique (tenant_id, utilisateur_id, endpoint)
```

### `conformite_logements`

```sql
id uuid pk
tenant_id uuid not null
logement_id uuid not null unique
numero_enregistrement text null
dpe_classe text null
copropriete_verifiee boolean not null default false
taxe_sejour_reglee boolean not null default false
source text null
source_date date null
updated_at timestamptz
```

### `import_annonces`

```sql
id uuid pk
tenant_id uuid not null
url_source text null
statut text not null  -- brouillon, valide, ignore
donnees jsonb not null default '{}'
logement_id uuid null
created_at timestamptz
unique (tenant_id, url_source) where url_source is not null
```

### `whatsapp_configs`

```sql
id uuid pk
scope text not null  -- plateforme, tenant
tenant_id uuid null references tenants(id)
phone_number_id text not null
token_ref text not null  -- référence au coffre, jamais le token
actif boolean not null default true
created_at, updated_at timestamptz
unique (scope, tenant_id)
```

Le mode `plateforme` est un seul enregistrement sans tenant ; le mode `tenant` est autorisé par l'admin et limité au tenant.

## 4. Relations

```
Tenant 1-n Logement 1-n Saison (par tenant, pas par logement)
Tenant 1-n Logement 1-n RegleLastMinute
Tenant 1-n Logement 1-n GapNight
Tenant 1-n Reservation 1-n EcheancePaiement 1-n Paiement
Reservation 1-1 Caution
FilVoyageur 1-n MessageCanal
Logement 1-n Avis 1-n DemandeAvis
Tenant 1-1 WidgetConfig
Utilisateur 1-n PushSubscription
Logement 1-1 ConformiteLogement
```

## 5. Règles de calcul

- `prixNuit = tarif.date.prixCentimes`
- `prixSaison = prixNuit × saison.multiplicateur_bp / 10000`
- `prixCanal = prixSaison × (1 + canal.prix_valeur / 10000)` si `pourcentage`, sinon `canal.prix_valeur`
- `prixLastMinute = prixCanal × (1 − remise_bp / 10000)` si conditions remplies
- `prixFinal = max(plancher, arrondi(prixLastMinute))`
- La taxe de séjour est calculée après le prix final, jamais avant.
- Le gap night ne s'applique que si le buffer ménage et les restrictions le permettent.

## 6. Migrations proposées

| # | Contenu | Type |
|---|---|---|
| M1 | colonnes `reservations` (`mode_reservation`, `import_source`, `test`, `echeancier_id`) | expand |
| M2 | colonnes `echeances_paiement` (`paiement_id`, `lien_paiement`) | expand |
| M3 | colonnes `paiements` (`type`, `rembourse_de`, `motif`) | expand |
| M4 | colonnes `cautions` (`expire_le`, `capture_le`) | expand |
| M5 | colonnes `canaux` (`prix_mode`, `prix_valeur`) | expand |
| M6 | colonnes `avis` (`source`, `external_id`, `date_externe`, `reponse`, `repond_le`) | expand |
| M7 | colonnes `fils_voyageur` (`dernier_entrant_le`, `canaux`) | expand |
| M8 | table `saisons` | create |
| M9 | table `regles_last_minute` | create |
| M10 | table `gap_nights` | create |
| M11 | table `messages_canal` | create |
| M12 | table `demandes_avis` | create |
| M13 | table `widget_configs` | create |
| M14 | table `push_subscriptions` | create |
| M15 | table `conformite_logements` | create |
| M16 | table `import_annonces` | create |
| M17 | table `whatsapp_configs` | create |

Chaque migration est additive, réversible par flag, et testée par `db:test-migrations` + `db:test-rls`.

## 7. Contraintes de sécurité

- RLS sur toutes les tables avec `tenant_id`.
- `push_subscriptions` : accès limité à l'utilisateur et au tenant.
- `messages_canal` : média stocké dans S3, URL signée, jamais publique.
- `import_annonces.donnees` : pas de secret, pas de token.
- `cautions` : `empreinte_id` n'est jamais exposé au voyageur.
- `paiements` : aucun numéro de carte, seulement `provider_id`.

## 8. Points à trancher

- `saisons` par tenant ou par logement ? Recommandation : par tenant, avec option `logement_id` null pour plus tard.
- `gap_nights` : table dédiée ou colonne `tarif.gap_ok` ? Recommandation : table dédiée pour l'audit.
- `avis` : étendre ou séparer ? Recommandation : étendre, avec `source` et `external_id`.
- `messages_canal` : dupliquer `messages` existant ou l'étendre ? Recommandation : nouvelle table, car les colonnes et les contraintes diffèrent.
