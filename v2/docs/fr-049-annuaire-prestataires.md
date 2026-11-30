# FR-049 — Annuaire des prestataires

## Modèle

Le profil prestataire complète le compte `users` (rôle `presta`) au lieu de
créer une identité parallèle :

| Champ | Rôle |
| --- | --- |
| `telephone` | contact opérationnel, 30 caractères maximum |
| `specialites` | types de mission couverts (`menage`, `maintenance`, `accueil`, `autre`) |
| `tarif_horaire_centimes` | tarif indicatif, entier positif, utilisé pour trier les candidats |
| `prestataire_zones` | zones couvertes ; aucune ligne = toutes les zones |

Les listes vides conservent le comportement historique : un compte presta sans
spécialité est polyvalent, un compte sans zone couvre tout le tenant. Aucun
compte existant ne devient indispatchable après migration.

## Règles métier

- `prestataireCompatible` exige un compte actif, une RC valide à la date de la
  mission, la spécialité de la mission (si le profil en déclare) et la zone du
  logement (si le profil en déclare).
- Le dispatch ne propose que les candidats compatibles, triés par tarif
  croissant puis par nom ; les tarifs nuls passent en dernier.
- L'enregistrement d'un profil valide le téléphone, les spécialités et le
  tarif, puis remplace transactionnellement les rattachements de zones.
- Une zone étrangère au tenant est refusée côté application **et** côté
  PostgreSQL.

## Défense en profondeur

`drizzle/0119_prestataires.sql` :

- ajoute les colonnes de profil et leurs contraintes (`users_telephone_check`,
  `users_tarif_horaire_check`, `users_specialites_check`) ;
- crée `prestataire_zones` avec clé primaire composite
  `(tenant_id, prestataire_id, zone_id)`, index `(tenant_id, zone_id)`, RLS et
  grants `lcd_app` ;
- installe le trigger `prestataire_zones_meme_tenant`, `SECURITY DEFINER` avec
  `search_path = public, pg_temp`, qui vérifie que le prestataire est bien un
  compte `presta` du tenant et que la zone appartient au même tenant.

## Intégration

- `/hote/intervenants` : annuaire filtrable par spécialité et zone, édition du
  contact, des spécialités, des zones et du tarif ; audit `prestataire.profil`.
- `/hote/dispatch` : candidats compatibles par mission, avec tarif affiché ;
  la proposition et l'acceptation revérifient la compatibilité côté cas
  d'usage.
- `/hote/entretien` : le prestataire est choisi dans l'annuaire ; le nom est
  résolu côté serveur avant l'enregistrement.
- Export tenant : les nouveaux champs `users` et la table
  `prestataire_zones` sont inclus.

## Validation

Tests : `tests/domain/prestataire.test.ts`,
`tests/application/prestataire.test.ts`, `tests/application/dispatch.test.ts`,
`tests/rls/prestataires.test.ts`.

La migration a été validée sur une base PostgreSQL 18 jetable (Docker local) :
les 120 migrations s'appliquent, puis `npm run db:test-garde-fous-006` vérifie
le comportement réel des garde-fous 0117 à 0119 (rattachement inter-tenant
refusé en `23514`, rôle non `presta` refusé, spécialité et tarif invalides
refusés, RLS applicative, trigger `SECURITY DEFINER`). La production n'a jamais
été utilisée pour cette validation.
