# Plan 006 — état d’implémentation

Ce document récapitule l’état réel de la V2 au regard de la spec
`specs/006-autonomie-et-finitions/spec.md`. La spec, le code et l’historique
Git priment sur les cases historiques de ce plan.

## FR-048 — dépenses propriétaire

- Une dépense imputée à un propriétaire est allouée **une seule fois** par
  propriétaire, puis répartie à parts égales entre ses logements ; le reste en
  centimes est distribué de façon déterministe.
- Les relevés archivés et le calculateur direct partagent la même règle.
- Tests : `tests/application/calculer-releve-direct.test.ts`.

## FR-049 — annuaire des prestataires

- Profil sur `users` : téléphone, spécialités, tarif horaire indicatif.
- `prestataire_zones` : rattachement aux zones, liste vide = toutes les zones.
- Migration `drizzle/0119_prestataires.sql` : contraintes, RLS, clé composite,
  trigger `SECURITY DEFINER` de même tenant.
- `/hote/intervenants` : annuaire filtrable et édition du profil (audit
  `prestataire.profil`).
- `/hote/dispatch` : candidats compatibles (spécialité + zone + RC), triés par
  tarif ; la proposition et l’acceptation revérifient la compatibilité.
- `/hote/entretien` : prestataire choisi dans l’annuaire.
- Export tenant : champs de profil et `prestataire_zones` inclus.
- Détail : `v2/docs/fr-049-annuaire-prestataires.md`.
- Tests : `tests/domain/prestataire.test.ts`,
  `tests/application/prestataire.test.ts`,
  `tests/application/dispatch.test.ts`, `tests/rls/prestataires.test.ts`.
- Migration validée sur PostgreSQL 18 jetable : `npm run db:test-migrations`
  (120 migrations) puis `npm run db:test-garde-fous-006` (isolation
  inter-tenant, rôle `presta`, contraintes de profil, RLS applicative).
  Jamais exécutée sur la production.

## FR-051 — zones opérationnelles

- Validation applicative : une zone soumise doit appartenir au tenant courant
  (`resoudreFiltreZone`, `400` sinon).
- Défense en profondeur : trigger `logements_zone_meme_tenant`
  (`SECURITY DEFINER`) dans `drizzle/0118_zone_tenant.sql`.
- Filtre `?zone=` sur les rapports, la comptabilité, les exports staff
  (réservations, factures, paiements, comptable, FEC, Factur-X) et les relevés
  / exports propriétaire.
- Priorité de zone d’un paiement : facture, puis réservation uniquement si
  `paiements.facture_id IS NULL` ; les paiements non rattachés sont exclus des
  vues par zone.
- Tests : `tests/lib/server/filtre-zone.test.ts`,
  `tests/rls/zone-filtres.test.ts`, tests d’affectation de zone.
- Trigger `logements_zone_meme_tenant` validé sur PostgreSQL 18 jetable :
  zone d’un autre tenant refusée en `23514`, zone absente acceptée.

## FR-053 — registre RGPD et rétention

- Registre des opérations, minimisation et rétention par tenant.
- Purges bornées et idempotentes.
- Migration 0117 validée sur PostgreSQL 18 jetable (colonnes de minimisation,
  fonction `duree_retention_rgpd`, contraintes de preuve).
- Purges rejouées sur une **sauvegarde restaurée** : `pg_dump` d’une base
  source jetable, restauration dans une seconde base, puis exécution des trois
  purges sous le rôle `lcd_app`. 30 contrôles couvrent les durées par tenant,
  les bornes `1–120`, l’ordre fichier-puis-ligne, le lot borné, l’idempotence
  et la conservation des lignes récentes ou d’un autre tenant.
- Détail et procédure : `v2/docs/fr-053-purges-rgpd.md` ;
  commande : `npm run db:test-purges-rgpd`.
- Aucune base de production n’a été accédée.

## FR-050 — escalade messagerie

- Domaine `escalade-messagerie.ts` : délai de première réponse et mots-clés
  d'urgence, comparaison insensible à la casse et aux accents.
- Câblage serveur : alertes persistées dans `alertes_exploitation`
  (idempotentes par clé), résolution quand la condition disparaît,
  notification par le canal configuré.
- Déclencheur unique : cron HTTP `/api/cron/escalade-messagerie`, enregistré
  dans le référentiel des tâches ; aucun ordonnanceur en processus parallèle.
- Tests : `tests/domain/escalade-messagerie.test.ts`.

## FR-052 — export FEC

- Génération à la demande depuis `/api/exports/fec`, filtrée par zone comme
  les autres exports comptables.
- Tests : `tests/domain/fec.test.ts` et tests d'export.

## FR-057 — calendrier multi-biens et déplacement d’un séjour

- Vue multi-biens (`?vue=multi`) : une ligne par logement, une cellule par
  jour, blocages OTA visibles, filtre de zone respecté.
- Déplacement d’un séjour par glisser-déposer ou par formulaire accessible
  au clavier ; durée conservée, anti-chevauchement séjours + blocages,
  isolation tenant.
- Détail : `v2/docs/fr-057-calendrier-multi-biens.md`.
- Tests : `tests/domain/planning-vue.test.ts`,
  `tests/application/deplacer-reservation.test.ts`.

## FR-056 — tournée staff

- Ordonnancement par zones, adresses et heures de rendez-vous, sans GPS :
  coûts de trajet explicites (même adresse 0, même zone 10, zones
  différentes 30 minutes).
- `/hote/missions/tournee` : date, filtre prestataire, ordre proposé, retards.
- Détail : `v2/docs/fr-056-tournee-staff.md`.
- Tests : `tests/domain/tournee.test.ts` (9 cas).

## FR-058 — upsells, prévisions de revenus, multi-entités

- `/hote/previsions` : prévisions mois par mois sur un horizon de 3, 6 ou 12
  mois, filtrables par zone, en lecture pure.
- Domaine `previsions-revenus.ts` : CA d'un séjour réparti au prorata des
  nuits, nuits futures seules vendables, ADR/RevPAR, potentiel au tarif moyen,
  projection des upsells au rendement observé, hypothèses affichées.
- Upsells lus dans `commandes_extras` (statuts confirmée/livrée) via
  `RapportsRepository.listerUpsellsParReservation`, sous RLS.
- Multi-entités : isolation stricte par tenant conservée ; consolidation de
  groupe explicitement hors périmètre et documentée (décision T-14).
- Détail : `v2/docs/fr-058-previsions-upsells.md`.
- Tests : `tests/domain/previsions-revenus.test.ts` (19 cas).

## FR-054 — connexion par lien magique

- Plugin Better Auth `magicLink` : lien à usage unique, valable 15 minutes,
  création de compte désactivée, 5 demandes / 60 s par e-mail et par IP.
- Anti-énumération : réponse identique pour un e-mail connu ou inconnu.
- `/login?/magic` et section « Connexion sans mot de passe » ; retour par
  `/login/retour`, qui redirige selon le rôle.
- Détail : `v2/docs/fr-054-magic-link.md`.

## FR-055 — vérification d’identité

- Décision staff sur la fiche de police : `verifiee` ou `refusee` (motif de
  3 à 240 caractères), auteur et horodatage ; aucune copie de pièce stockée.
- Migration `0120_verification_identite.sql` : colonnes, contraintes de
  cohérence, index et FK `users` ; purge 6 mois conservée.
- Écran `/hote/verifications-identite` (admin, hôte, opérateur) et statut
  visible côté voyageur sur `/voyageur/police`.
- Détail : `v2/docs/fr-055-verification-identite.md`.

## Reste à faire

- Aucun FR ouvert : FR-001 → FR-058 sont implémentés et testés.
- Aucun autre écart connu entre la spec 006, le code et les plans.
