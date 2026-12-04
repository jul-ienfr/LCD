# Vérifications base de données — 2026-12-04

```text
Statut : ACTIF
Base : PostgreSQL 18 local (conteneur v2-postgres-1, compose.dev.yml)
Poste : v2/ — migrations 0001 → 0125
```

## Ce qui a été exécuté

| Commande | Résultat |
|---|---|
| `npm run db:migrate` | appliquée jusqu'à 0125 ; les quatre tables du périmètre et `users.portee_logements` (défaut `tenant`) sont en base |
| `npm run db:test-migrations` | **VALIDÉ** : 126 migrations, 121 tables, 103 en RLS, 103 policies, base neuve vide, rôle `lcd_app` autorisé |
| `npm run db:test-rls` | **VALIDÉ** sur toutes les familles, y compris le nouveau contrôle « périmètre des logements » |
| `npm run db:check` | journal Drizzle cohérent |
| Base neuve (schéma) | 126/126 migrations appliquées sur une base jetable |

Contrôle de périmètre ajouté à `scripts/verifier-rls.mjs` : les quatre
tables (`groupes_logements`, `groupe_logements_membres`,
`groupe_logements_droits`, `logement_utilisateurs`) sont lues avec le bon
tenant, invisibles depuis un autre tenant, et une écriture inter-espaces est
refusée par la RLS.

## Écart de journal constaté puis résolu

Sur la base locale existante, 122 migrations étaient appliquées pour 126 au
journal. Le journal sautait `0123_droits_ha`, `0124_etats_ha` et
`0125_perimetre_logements` (fichiers SQL écrits sans entrée). Les trois entrées
sont désormais présentes ; `db:test-migrations` sur base neuve applique bien
les 126.

Reste un écart **local uniquement**, désormais résolu : `0121_executions_taches_request_id`
était appliquée en SQL mais absente du registre `drizzle.__drizzle_migrations`.
Le migrateur ne compare qu'à la **dernière** ligne du registre, donc les
migrations 0122 → 0125 étaient considérées comme déjà passées et 0121 n'était
jamais rejouée. La ligne a été réinsérée avec l'empreinte du fichier (sauvegarde
du registre dans `tmp-backups/drizzle-ledger-2026-12-04.json`) : la base locale
compte maintenant 126/126, comme une base neuve.
Le schéma est correct (colonne `request_id` présente) ; une base neuve est
conforme (126/126). Ne pas réécrire une migration appliquée : c'est le
comportement attendu de la règle « immuable après application ».

## Non couvert

- Aucun écran n'a été exercé dans un vrai navigateur sur cette base.
- Les écarts connus du périmètre (compta, rapports, recherche globale,
  prévisions) restent à l'échelle du tenant, voir
  `docs/perimetre-logements.md`.

## Retrait

Le conteneur de test peut rester arrêté hors session :
`docker compose -f compose.dev.yml stop postgres`.
