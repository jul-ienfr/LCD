# FR-053 — Registre RGPD, rétention et purges

## Registre et durées

Le registre `rgpd_registres` porte, par tenant, les dix traitements de
`src/domain/rgpd.ts` et leur durée de conservation (`1` à `120` mois). La
fonction SQL `duree_retention_rgpd(tenant, code, défaut)` applique la même
borne : une entrée absente retombe sur le défaut applicatif, une valeur écrite
hors interface est ramenée dans l'intervalle `1–120`.

## Trois familles de données personnelles

`drizzle/0117_rgpd_operations.sql` ajoute les purges des données les plus
sensibles. Toutes passent par des fonctions `SECURITY DEFINER` avec
`search_path = public, pg_temp` : les tables métier restent sous RLS, le rôle
applicatif ne supprime que ce que la rétention couvre.

| Famille | Ce qui est effacé | Ce qui est conservé |
| --- | --- | --- |
| `depenses` | la ligne entière, après effacement du justificatif externe | rien ; le fichier part avant la ligne |
| `pointages` | durée prévue, début/fin réels, sources et instants de réception | la mission, son affectation et son statut |
| `validations` | motif de refus, dates de soumission/validation, identifiant du validateur, historique des transitions | statut final et agrégat `preuve_refus_historique` pour le score |

Garanties vérifiées :

- sélection bornée (`LIMIT` 200 par défaut, 1 000 maximum) ;
- purge idempotente : un second passage ne supprime rien de plus ;
- une dépense dont le fichier n'a pas pu être effacé est conservée et
  repoussée en fin de file (`justificatif_rgpd_dernier_echec_le`) ;
- une preuve encore « soumise » garde son horodatage de soumission jusqu'à la
  décision finale ;
- les lignes des autres tenants et les lignes encore dans la rétention ne sont
  jamais touchées.

## Rejeu sur sauvegarde restaurée

Une sauvegarde non restaurée ne prouve rien. La validation complète se fait
sur une base jetable, jamais sur la production :

```bash
docker run -d --name lcd-purges-rgpd \
  -e POSTGRES_PASSWORD=lcd -e POSTGRES_USER=lcd -e POSTGRES_DB=lcd \
  -p 55434:5432 postgres:18-alpine

cd v2
MIGRATION_DATABASE_URL=postgres://lcd:lcd@127.0.0.1:55434/lcd \
PG_CONTAINER=lcd-purges-rgpd \
npm run db:test-purges-rgpd
```

Le script `scripts/verifier-purges-rgpd.mjs` :

1. crée une base source éphémère et applique les 120 migrations ;
2. insère un jeu multi-tenant avec des lignes expirées et récentes, un
   registre à durée courte, un tenant sans registre et des valeurs hors bornes
   (`0`, `999`) ;
3. prend un `pg_dump` de la source et le restaure dans une seconde base ;
4. vérifie que la copie restaurée contient exactement les mêmes comptes ;
5. rejoue les purges **sur la copie restaurée**, sous le rôle `lcd_app`.

## Résultat de la validation

PostgreSQL 18.6 jetable (Docker local), 120 migrations, 8 comptes comparés
entre source et restauration, 30 contrôles :

- durée du tenant prioritaire, repli sur le défaut, bornes `1–120` ;
- dépenses : sélection bornée, fichier d'abord, échec repoussé, idempotence ;
- pointages : temps effacés, mission conservée, autres tenants intacts ;
- validations : détails anonymisés, statut et historique de refus conservés,
  transitions supprimées ;
- lot limité à 2 sur 5 lignes expirées ;
- six fonctions `SECURITY DEFINER`, exécution accordée à `lcd_app`.

`npm run db:test-migrations` et `npm run db:test-garde-fous-006` restent les
contrôles complémentaires (schéma, RLS, triggers 0117–0119). Aucune base de
production n'a été accédée.
