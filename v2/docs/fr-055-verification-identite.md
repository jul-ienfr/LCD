# FR-055 — Vérification d'identité du voyageur

## Objectif

Permettre à l'exploitant de contrôler l'identité d'un voyageur avant l'arrivée
et d'en conserver la preuve, sans stocker de copie de pièce d'identité.

## Principe « privacy by design »

La vérification s'appuie sur la **fiche de police** déjà créée pour chaque
séjour. Aucune image, scan ou numéro de pièce n'est enregistré : l'exploitant
regarde la pièce en présence du voyageur, puis appose une décision sur la
fiche. Les nouvelles colonnes héritent de la purge à 6 mois déjà appliquée à
`fiches_police` (`purge_at`).

## Modèle de données

Migration `drizzle/0120_verification_identite.sql` :

| Colonne | Type | Contrainte |
| --- | --- | --- |
| `verification_statut` | `text` | `NOT NULL DEFAULT 'non_verifiee'`, `IN ('non_verifiee','verifiee','refusee')` |
| `verifie_le` | `timestamptz` | — |
| `verifie_par` | `text` | FK `users(id)` `ON DELETE SET NULL` |
| `motif_refus` | `text` | 3 à 240 caractères si refus |

Contrainte de cohérence `fiches_police_verification_coherence_check` :

- `non_verifiee` → `verifie_le`, `verifie_par`, `motif_refus` tous `NULL` ;
- `verifiee` → `verifie_le` et `verifie_par` renseignés, `motif_refus` `NULL` ;
- `refusee` → `verifie_le` et `verifie_par` renseignés, `motif_refus` entre
  3 et 240 caractères après `btrim`.

Index `fiches_police_tenant_verification_idx` sur
`(tenant_id, verification_statut)` pour le filtrage par statut.

`verifie_par` est de type `text` car `users.id` est un identifiant texte
(Better Auth), pas un `uuid`.

## Domaine

`src/domain/verification-identite.ts` :

- `StatutVerificationIdentite = "non_verifiee" | "verifiee" | "refusee"`.
- `FicheAVerifier` : champs de la fiche utiles au contrôle.
- `ficheComplete(fiche)` : nom, prénoms, nationalité, date et lieu de
  naissance, domicile et téléphone renseignés.
- `validerDecisionVerification(fiche, decision)` : refuse une fiche incomplète
  pour une validation, exige un motif de 3 à 240 caractères pour un refus, et
  produit `MiseAJourVerification`.
- `verificationAttendue(...)`, `compterVerifications(...)` : aides d'affichage.

Nouveau code d'erreur : `VERIFICATION_IDENTITE_INVALIDE`.

## Application

- Port `src/application/ports/verification-identite-repository.ts` :
  `listerPourVerification`, `trouverParId`, `decider`.
- Cas d'usage `ExaminerVerificationIdentite` :
  1. relit la fiche **sous le tenant** (aucun identifiant de formulaire ne peut
     viser un autre espace) ;
  2. refuse une fiche déjà vérifiée ;
  3. valide la décision via le domaine ;
  4. applique la mise à jour ; `decider` ne touche pas une fiche déjà
     `verifiee` (`UPDATE … WHERE verification_statut <> 'verifiee'`) ;
  5. lève une erreur si l'écriture concurrente n'a rien modifié.

## Infrastructure

`DrizzleVerificationIdentiteRepository` joint `fiches_police` avec
`reservations` et `logements` (même tenant) pour fournir la référence de
réservation, le nom du client, les dates de séjour et le logement.

## Interface

### Staff — `/hote/verifications-identite`

- Rôles : `super_admin`, `admin`, `hote`, `operateur`.
- Fenêtre par défaut : séjours terminés depuis 7 jours à ceux commençant dans
  21 jours.
- Filtre par statut, KPI (total, vérifiées, en attente, refusées).
- Actions `verifier` et `refuser` (motif obligatoire), journalisées via
  `logAudit` (`verification_identite.verifier` / `.refuser`).
- Rappel visible : aucune copie de pièce n'est conservée.
- Entrée de navigation ajoutée sous « Conformité / réglementaire », après la
  fiche de police, avec `ROLES_GARDES` aligné sur le `requireRole` serveur.

### Voyageur — `/voyageur/police`

Chaque fiche affiche son statut (« Identité vérifiée », « Identité refusée »,
« Contrôle à l'arrivée »), le motif de refus le cas échéant, et précise que la
pièce est contrôlée à l'arrivée sans être copiée.

## i18n

`src/lib/i18n-verifications-identite.ts` fournit fr, en, es, it, de.
`src/lib/i18n-nav.ts` ajoute `verificationsIdentite` dans les cinq langues.

## Tests

- `tests/domain/verification-identite.test.ts` : 8 tests (fiche complète,
  refus motivé, bornes du motif, incohérences).
- `tests/application/examiner-verification-identite.test.ts` : 5 tests
  (validation, refus, autre tenant, déjà vérifiée, écriture concurrente).
- `npm run check` : 0 erreur, 0 avertissement.
- `npm test` : suite complète verte.
- `npm run db:test-migrations` sur PostgreSQL jetable : **121 migrations**,
  109 tables, 91 en RLS, 91 policies, base vide, rôle `lcd_app` autorisé.

## Hors périmètre

- OCR ou lecture automatique de pièce : non retenu, pour éviter tout stockage
  d'image.
- Vérification côté voyageur : le contrôle est fait en présence, par le staff.
