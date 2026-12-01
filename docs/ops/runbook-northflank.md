# Runbook — déploiement Northflank Sandbox (phase de test)

```text
Statut : ACTIF
Propriétaire : exploitation
Dernière vérification : 2026-05-15
Remplace / remplacé par : docs/ops/runbook-production.md pour la cible ADR-07
Source de vérité : docs/decisions/ADR-07-hebergement-gratuit-northflank.md
```

- **Cible** : Northflank Cloud, plan Developer Sandbox, région `europe-west`
- **Coût** : 0 € tant que la consommation reste sous le crédit mensuel de 20 $
- **Feature** : `specs/005-mise-en-production` (T040 à T058, variante gratuite)
- **Règle** : une preuve datée par étape. Une étape sans preuve n'est pas faite.

---

## 0. Prérequis

- [ ] Compte Northflank créé, carte bancaire enregistrée (obligatoire pour le
      plan Sandbox, aucun débit sous le crédit).
- [ ] Alerte de dépense réglée à 20 $ (Billing → Billing thresholds).
- [ ] Dépôt GitHub accessible à Northflank (intégration GitHub).
- [ ] Domaine disponible, titulaire = exploitant.

---

## 1. Créer le projet et la base

1. **Project** → `lcd`, région `europe-west`.
2. **Addons** → PostgreSQL, 10 Go de disque, même région.
3. Noter les valeurs de connexion :
   - hôte, port, base, utilisateur **owner**, mot de passe ;
   - construire `MIGRATION_DATABASE_URL` (owner) ;
   - créer ensuite le rôle applicatif `lcd_app` (étape 3) puis `DATABASE_URL`.
4. **Volumes** → créer un volume `photos`, 5 Go, monté sur `/var/lib/lcd/photos`.

Preuve : capture des deux URIs (sans mot de passe affiché).

---

## 2. Créer le service `web`

| Réglage | Valeur |
| --- | --- |
| Source | dépôt GitHub, branche de déploiement |
| Build | Dockerfile `v2/Dockerfile`, cible `runner` |
| Plan | `nf-compute-20` (0,2 vCPU / 512 Mo) — 5,40 $/mois |
| Port | `3000`, protocole HTTP |
| Healthcheck | `GET /api/health` |
| Volume | `photos` → `/var/lib/lcd/photos` |
| Région | `europe-west` |

Variables d'environnement : reprendre `v2/.env.prod.example` en remplaçant
`MIGRATION_DATABASE_URL` par **vide** sur le service `web` (le runtime n'a
jamais la connexion owner), et `DATABASE_URL` par l'URI du rôle `lcd_app`.

Variables spécifiques à la plateforme :

```text
NODE_ENV=production
BODY_SIZE_LIMIT=12M
PROTOCOL_HEADER=x-forwarded-proto
HOST_HEADER=x-forwarded-host
ORIGIN=https://<domaine>
APP_URL=https://<domaine>
BETTER_AUTH_URL=https://<domaine>
STOCKAGE_LOCAL_DIR=/var/lib/lcd/photos
```

---

## 3. Appliquer les migrations (job ponctuel)

Créer un **job** Northflank, même image, cible `tools`, commande `npm run db:migrate`,
avec `MIGRATION_DATABASE_URL` renseigné. L'exécuter une fois, puis :

1. créer le rôle applicatif : `npm run db:role-app` (même job, seconde commande) ;
2. initialiser le compte administrateur : `npm run db:seed`, avec
   `SEED_ADMIN_EMAIL` et `SEED_ADMIN_PASSWORD` (12 caractères minimum).
   Le script bascule de lui-même sur `MIGRATION_DATABASE_URL` ; retirer les
   deux variables du job après la première exécution réussie.
3. vérifier : `npm run db:check` ;
4. vérifier le nombre de migrations en base (122 attendues au 2026-12-01).

Les variables de la base distante doivent porter `?sslmode=require` : le script
de rôle active TLS dès qu'il voit ce paramètre, et Northflank refuse les
connexions non chiffrées.

Preuve : sortie du job archivée.

---

## 4. Domaine et TLS

1. Dans Northflank : **Domains** → ajouter le domaine au service `web`.
2. Chez le registrar : `CNAME` vers la cible fournie, ou `A` vers l'IP fournie.
3. Attendre la propagation puis le certificat (automatique).
4. Vérifier : `curl -I https://<domaine>` → `200` et `strict-transport-security`.

Preuve : en-têtes HTTPS capturés.

---

## 5. E-mail

1. Créer le compte SMTP (Brevo recommandé, déjà intégré au produit).
2. Renseigner SPF, DKIM et DMARC sur le domaine.
3. Passer `EMAIL_ENABLED=true` seulement après vérification des trois.
4. Envoyer un e-mail réel vers une boîte externe et vérifier l'arrivée hors spam.

Preuve : capture de réception avec en-têtes d'authentification.

---

## 6. Planificateurs et crons

Northflank n'exécute pas de cron in-process fiable : garder les workflows
GitHub Actions déjà présents.

| Workflow | Rôle | Variable requise |
| --- | --- | --- |
| `v2-moniteur-externe.yml` | sonde `/api/health`, `/api/ready`, `/login` toutes les 5 min | `LCD_APP_URL` |
| `v2-backup.yml` | sauvegarde chiffrée, artefact privé | `MIGRATION_DATABASE_URL`, `BACKUP_ENCRYPTION_KEY` |
| `v2-verif-restauration.yml` | restauration hebdomadaire prouvée | idem |
| `v2-verif-sauvegarde.yml` | contrôle de fraîcheur de la copie | idem |
| `v2-recette-quotidienne.yml` | e2e quotidiens | `LCD_APP_URL` |
| `v2-relances.yml`, `v2-webhooks.yml`, `v2-sync-ota.yml` | crons HTTP protégés | `LCD_APP_URL`, `CRON_SECRET` |

Renseigner `LCD_APP_URL` dans les variables du dépôt GitHub.

Preuve : un run vert par workflow, lien archivé.

---

## 7. Vérifications de sortie

- [ ] `/api/health` → `200`, `db: up`
- [ ] `/api/ready` → `200`, `schema: ok`, `rls: ok`
- [ ] Connexion admin + 2FA
- [ ] Un e-mail réel reçu
- [ ] Une sauvegarde produite et restaurée sur base jetable
- [ ] Une alerte reçue par le canal configuré
- [ ] Une photo de preuve uploadée puis relue après redémarrage du service
- [ ] Consommation affichée sous 20 $ dans Billing

Preuve : `docs/ops/preuves-mise-en-production-2026-11.md` complété.

---

## 8. Retour arrière

1. Northflank conserve les déploiements précédents : **Rollback** vers le build
   antérieur en un clic.
2. Restauration de la base : `npm run db:restore-test` sur une base jetable,
   puis bascule si nécessaire.
3. Le service `web` ne portant aucune donnée, un retour arrière ne coûte que le
   temps de redéploiement.

---

## 9. Migration ultérieure vers ADR-06 (VPS)

Le jour où un seuil de l'ADR-07 est franchi :

1. provisionner le VPS selon `docs/ops/runbook-production.md` ;
2. restaurer la dernière sauvegarde chiffrée sur le PostgreSQL du VPS ;
3. copier le volume `photos` (archive produite par `v2-backup.yml`) ;
4. pointer le DNS vers le VPS, TTL 300 s ;
5. conserver Northflank actif 7 jours en repli, puis le suspendre.
