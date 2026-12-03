# Phase 1 — Data Model : contrôle HA et cycle de vie du séjour

**Feature** : `008-controle-ha-depuis-lcd` | **Date** : 2026-12-02

---

## 1. Vue d'ensemble

```text
tenants
  └── logements
        ├── droits_ha          (qui peut quoi, sur ce logement)
        └── reservations       (déjà existant)
              └── fenêtre       (DÉRIVÉE à chaque lecture, jamais stockée)
```

Le point clé : **la fenêtre n'est pas une table**. Elle se calcule depuis
`reservations` avec `fenetreAcces()`. Stocker une fenêtre créerait une seconde
vérité qui divergerait au premier déplacement.

---

## 2. Tables

### `droits_ha`

Le **niveau** distingue ce qui reste après le départ (informations) de ce qui
s'arrête (le logement). Sans lui, on ne peut pas exprimer « il peut encore lire
le guide, mais plus toucher la clim ».

| Colonne | Type | Contrainte | Note |
|---|---|---|---|
| `id` | uuid | PK | |
| `tenant_id` | uuid | not null, FK tenants | RLS |
| `logement_id` | uuid | not null, FK logements on delete cascade | |
| `profil` | text | not null | `admin`, `gestionnaire`, `proprietaire`, `voyageur` |
| `niveau` | text | not null default `action` | `lecture` ou `action` |
| `capacite` | text | not null | clé de `capacites.yaml` |
| `cible` | text | not null | nom logique (`clim_salon`) |
| `limites` | jsonb | not null default `{}` | `{min, max, pas, quotaHoraire}` |
| `source` | text | not null | `role` ou `sejour` |
| `actif` | boolean | not null default true | |
| `created_at`, `updated_at` | timestamptz | not null | |

Index : `unique (logement_id, profil, capacite, cible)` et
`(tenant_id, logement_id)`.
Contraintes : `CHECK (source IN ('role','sejour'))`,
`CHECK (niveau IN ('lecture','action'))`.

**Règle** : une capacité de `niveau = lecture` reste accordée hors fenêtre.
Une capacité de `niveau = action` est refusée dès que la fenêtre est fermée
(FR-003, FR-004).

### Défauts par profil (correction du 3 décembre)

`droits_ha` n'est alimentée par aucune migration : sans défauts, **toute
commande était refusée**. Le dépôt fusionne donc trois sources, dans cet ordre :

1. `droitsParDefaut()` (domaine) : la matrice ci-dessous ;
2. les lignes `actif = true` : elles remplacent le défaut sur leur clé ;
3. les lignes `actif = false` : elles **retirent** le droit, défaut compris.

| Capacité | gestionnaire | propriétaire | voyageur |
|---|---|---|---|
| `lire_etat` | action | lecture | lecture |
| `consigne_clim` | action | action, 18–24 °C | action |
| `consigne_chauffage` | action | action, 16–21 °C | action |
| `lumieres` | action | — | action |
| `ouvrir_porte` | action | — | action |
| `scenario` | action | — | action |

Les bornes d'un droit ne peuvent que **restreindre** celles de la capacité
(`bornesEffectives`) : une ligne ancienne portant `max: 40` sur une capacité
née à 30 n'ouvre rien au-delà de 30.

### `clotures_sejour`

Le départ anticipé doit être daté et attribué : une réservation `terminee` ne
dit pas **quand** quelqu'un est parti.

| Colonne | Type | Contrainte | Note |
|---|---|---|---|
| `id` | uuid | PK | |
| `tenant_id` | uuid | not null | RLS |
| `reservation_id` | uuid | not null, FK reservations on delete cascade | |
| `fin_reelle` | timestamptz | not null | instant du départ constaté |
| `acteur` | text | not null | qui l'a signalé |
| `motif` | text | not null | `voyageur`, `gestionnaire`, `fin_naturelle` |
| `created_at` | timestamptz | not null | |

Index : `unique (reservation_id)` — une clôture par séjour, rejouable par
`ref` ou par date.

### `commandes_ha` (journal opérationnel)

Pour l'idempotence et la vérification d'effet, distinct de `audit_logs` qui
garde la trace légale.

| Colonne | Type | Contrainte | Note |
|---|---|---|---|
| `id` | uuid | PK | |
| `tenant_id` | uuid | not null | RLS |
| `logement_id` | uuid | not null | |
| `capacite` | text | not null | |
| `cible` | text | not null | |
| `valeur` | jsonb | | consigne demandée |
| `ref` | text | not null | idempotence |
| `acteur` | text | not null | |
| `profil` | text | not null | |
| `outcome` | text | not null | `performed`, `refused`, `failed`, `sans_effet` |
| `reason` | text | | motif fermé |
| `etat_avant` | jsonb | | pour comparer après |
| `etat_apres` | jsonb | | relu à +10 s |
| `created_at` | timestamptz | not null | |

Index : `unique (tenant_id, ref)`, `(logement_id, created_at)`.

---

## 3. La fenêtre, dérivée

```ts
// Aucune table. Une fonction, appelée à chaque lecture.
fenetreSejour(reservation, logement) → { valideDe, valideA }
```

Règles de calcul, dans l'ordre :

1. si une ligne `clotures_sejour` existe → `valideA = fin_reelle` ;
2. si `reservation.statut = 'annulee'` → aucune action possible, quel que soit
   l'instant ;
3. sinon `fenetreAcces({ arrivee: debut, depart: fin, heureArrivee, heureDepart })`.

L'heure vient du logement (`checkinHeure` existant) ou des défauts 15 h / 11 h.
L'heure de départ n'existe pas encore par logement : à ajouter (`checkoutHeure`),
sans quoi la borne de fin reste 11 h globale.

---

## 3 bis. Table `blocages` — colonnes à ajouter

La table existe (`blocages`) mais ne porte ni acteur ni source de décision :
elle est remplie par l'import ICS avec `source: 'import-ics'`. Pour autoriser
trois profils à bloquer, il faut savoir **qui** a posé le blocage.

| Colonne | Type | Note |
|---|---|---|
| `acteur_id` | text null | utilisateur qui a posé le blocage ; `null` pour un import |
| `source` | text | existant : `import-ics`, à étendre avec `manuel` |
| `motif` | text null | existant : raison lisible (travaux, usage propriétaire) |

**Règle de retrait** :

| Source | Qui peut retirer |
|---|---|
| `manuel` | son auteur, ou un administrateur |
| `import-ics` | personne à la main ; seul le flux qui l'a créé le retire |

Le motif n'est pas décoratif : il explique au voyageur pourquoi la prolongation
est refusée, et il sert de preuve en cas de litige.

## 4. Tables existantes modifiées

| Table | Modification | Raison |
|---|---|---|
| `logements` | `+ checkout_heure text null` | la borne de fin doit être par logement |
| `logements` | `+ prolongation_politique text not null default 'grille_courante'` | quel prix pour une nuit ajoutée |
| `logements` | `+ prolongation_remise_bp integer not null default 1000` | remise en points de base, utilisée seulement en `degressif` (1000 = 10 %) |
| `reservations` | aucune | les dates suffisent ; la fenêtre est dérivée |

**Pas** de colonne `fenetre_*` : ce serait la seconde vérité.

Contraintes sur les nouvelles colonnes :

```sql
CHECK (prolongation_politique IN ('grille_courante','pleine_nuit','degressif'))
CHECK (prolongation_remise_bp BETWEEN 0 AND 5000)  -- 0 à 50 %
```

Le paramétrage vit **dans le logement** : il suit le bien, pas l'acteur. Deux
logements du même propriétaire peuvent avoir deux politiques.

---

## 5. Invariants

| # | Invariant | Porté par |
|---|---|---|
| I1 | Une fenêtre n'est jamais stockée | revue + test qui grep le schéma |
| I2 | Le jeton ne porte aucune date de séjour | test de `voyager-token` |
| I3 | Un séjour annulé n'autorise aucune action | test de bout en bout |
| I4 | Une clôture est unique par réservation | index unique |
| I5 | `droits_ha.capacite` existe dans `capacites.yaml` | test de chargement |
| I6 | Deux capacités identiques sur le même logement sont impossibles | index unique |
| I7 | L'audit porte l'acteur réel, pas « voir-comme » | test |

---

## 6. Motifs de refus (vocabulaire fermé)

| Motif | Sens |
|---|---|
| `hors_fenetre` | avant l'arrivée ou après le départ |
| `sejour_annule` | réservation annulée |
| `sejour_cloture` | départ signalé |
| `capacite_inconnue` | absente de `capacites.yaml` |
| `hors_bornes` | valeur hors `limites` |
| `quota_depasse` | trop de changements sur la fenêtre |
| `box_injoignable` | HA ne répond pas |
| `sans_effet` | commande acceptée, état inchangé |
| `non_autorise` | le profil n'a pas cette capacité sur ce logement |

Le vocabulaire est fermé : tout motif inconnu devient `non_autorise` avec le
texte d'origine conservé.

---

## 7. Transitions du séjour

```text
confirmée
  ├─ prolongée ............ confirmée (dates modifiées, fenêtre recalculée)
  ├─ déplacée ............. confirmée (dates modifiées, fenêtre recalculée)
  ├─ clôturée (départ anticipé) → terminée + clôture(fin_reelle)
  ├─ annulée .............. annulée (accès révoqués)
  └─ fin naturelle ........ terminée à valideA
```

Chaque transition recalcule la fenêtre implicitement, puisqu'elle est dérivée.
Le seul état à écrire est `clotures_sejour` pour un départ anticipé.

---

## 8. Ce que ce modèle ne contient pas

- Aucune fenêtre stockée.
- Aucun `entity_id` HA.
- Aucun `domaine.service` libre.
- Aucune règle d'horloge dupliquée : une seule fonction.
