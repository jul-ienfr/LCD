# Monitoring et observabilité

```text
Statut : ACTIF
Propriétaire : exploitation
Dernière vérification : 2026-11-20
Remplace / remplacé par : —
Source de vérité : v2/compose.prod.yml
```

Cible : VPS Docker + Caddy (ADR-06). Les URL Netlify ne sont plus valables.

## Sentry (erreurs)

Le code est branché : `src/lib/telemetry.ts` envoie les erreurs serveur et les
erreurs client (via `/api/telemetry`) au format Sentry, **sans SDK**.

1. Créer un projet Sentry Node.
2. Copier la DSN (`https://<key>@<host>/<project>`).
3. `.env.prod` → `SENTRY_DSN=...` et `SENTRY_ENVIRONMENT=production`.
4. `docker compose --env-file .env.prod -f compose.prod.yml up -d web`.
5. Provoquer une erreur contrôlée et vérifier l'événement.

Sans `SENTRY_DSN`, l'envoi est un no-op : aucune erreur applicative n'est
cassée. Les messages sont tronqués et les clés `password`, `token`, `secret`,
`cookie`, `authorization`, `session`, `apiKey` sont masquées.

## Uptime Kuma (disponibilité)

Déployé par défaut avec la pile (FR-004) : aucun profil à activer. Le
tableau des monitors ci-dessous est la **configuration versionnée de
référence** ; le volume `uptime_kuma` ne garde que l'état local. Toute
modification se fait d'abord dans le tableau, puis dans l'interface.

```bash
cd /opt/lcd/v2
docker compose --env-file .env.prod -f compose.prod.yml \
  up -d uptime-kuma
```

Uptime Kuma écoute sur `127.0.0.1:3001` ; y accéder par tunnel SSH :

```bash
ssh -L 3001:127.0.0.1:3001 user@VPS
# puis http://localhost:3001
```

Monitors :

| Monitor | URL | Intervalle | En-tête |
|---|---|---|---|
| API live | `https://$DOMAIN/api/health` | 60 s | — |
| API + DB + RLS | `https://$DOMAIN/api/ready` | 60 s | — |
| Login | `https://$DOMAIN/login` | 5 min | — |
| Santé système | `https://$DOMAIN/api/health/systeme` | 5 min | `x-health-token: $HEALTH_TOKEN` |
| Flux OTA | `https://$DOMAIN/api/ics/sante` | 5 min | `Authorization: Bearer $CRON_SECRET` |
| Fournisseurs | `https://$DOMAIN/api/cron/sante-fournisseurs` | 5 min | `Authorization: Bearer $CRON_SECRET` |
| Facture publique | une URL `/facture/<token>` de test | 5 min | — |

`/api/health` ne dépend pas de la base ; `/api/ready` renvoie `503` si
PostgreSQL est down, si une migration manque ou si la RLS n'est pas sûre.
`/api/health/systeme` renvoie `503` si le disque passe sous `ALERTE_DISQUE_GO`,
si le certificat expire dans moins de `ALERTE_TLS_JOURS` ou si la box n'a plus
donné de heartbeat depuis `BOX_HEARTBEAT_MAX_MINUTES`. Configurer une
notification (email, ntfy, Slack) et la tester avec un monitor volontairement
faux.

## Prometheus (métriques)

`/api/metrics` expose l'état du processus (`lcd_up`, `lcd_ready`,
`lcd_db_latency_ms`, `lcd_uptime_seconds`) et des compteurs **dérivés de la
base** à chaque scrape (`lcd_executions_24h`, `lcd_alertes`,
`lcd_evenements_stripe_24h`, `lcd_journaux_24h`, `lcd_connexions_bloquees`,
`lcd_compteurs_collectes`) : ils survivent au redémarrage et ne divergent
jamais de l'état réel. Si la base est injoignable, les séries de compteurs
sont omises et `lcd_compteurs_collectes` vaut `0` — l'endpoint reste debout.

```bash
cd /opt/lcd/v2
docker compose --env-file .env.prod -f compose.prod.yml \
  up -d prometheus
```

Prometheus écoute sur `127.0.0.1:9090` ; y accéder par tunnel SSH :

```bash
ssh -L 9090:127.0.0.1:9090 user@VPS
# puis http://localhost:9090 → Status → Targets → cible `lcd` en UP
```

- Config versionnée : `monitoring/prometheus.yml` (scrape toutes les 60 s,
  cible `web:3000`, rétention TSDB 30 jours) ;
- jeton : Prometheus n'étend pas les variables d'environnement dans sa
  configuration, le jeton est donc lu par `credentials_file` dans
  `monitoring/metrics_token`, régénéré depuis `.env.prod` à chaque
  déploiement (`scripts/deployer.sh`) et jamais versionné ; une rotation
  prend effet au scrape suivant, sans redémarrage ;
- sans `METRICS_TOKEN` (endpoint public), le fichier est vide et
  l'application ignore l'en-tête — comportement assumé, la page `/secrets`
  affiche l'état du jeton ;
- contrôle rapide : `lcd_up 1` et `lcd_compteurs_collectes 1` dans les
  résultats de la requête.

En local (serveur de dev sur l'hôte) :

```bash
touch monitoring/metrics_token   # si absent
docker compose -f compose.monitoring.yml up -d
# http://localhost:9090 → cible `lcd` (web:host-gateway → :3000) en UP
```

## Intégrations fournisseurs (disjoncteur)

Tout appel sortant (channel manager, Stripe, email, SMS, WhatsApp, LLM) suit
une politique de retry/backoff : 429, 5xx et erreurs réseau sont rejoués
avec un délai croissant plafonné ; les refus métier (4xx) ne sont jamais
rejoués ; les écritures Stripe portent une clé d'idempotence, donc un rejeu
ne crée jamais de doublon. Seuil et cadences se règlent par variables
d'environnement (`FOURNISSEUR_DISJONCTEUR_SEUIL`, défaut 5), sans
redéploiement.

Après `FOURNISSEUR_DISJONCTEUR_SEUIL` échecs consécutifs sur une affectation,
le disjoncteur met l'intégration en pause automatique : plus d'ARI poussé
pour ce logement, le flux iCal reste le mode secours, une alerte critique
part vers `ALERTE_EMAIL`, et la sonde `sante-fournisseurs` renvoie 503 avec
la liste `pauses`.

Reprise (tracée dans le journal d'audit) :

1. `/supervision/fournisseurs` → la ligne du logement affiche « Pause
   automatique » avec la date et le nombre d'échecs ;
2. vérifier la cause (clé expirée, quota, panne du fournisseur) — le message
   de la dernière erreur est affiché sur la ligne ;
3. bouton **Reprendre** : l'affectation repasse active, le compteur
   d'échecs repart à zéro ; la synchronisation suivante confirme le retour à
   la normale (l'alerte se referme d'elle-même au premier succès).

## Logs

- logs JSON sur stdout (`src/lib/logger.ts`) ;
- `docker compose --env-file .env.prod -f compose.prod.yml logs -f web` ;
- rotation Docker intégrée (`compose.prod.yml`) : 7 fichiers de 20 Mo par
  service, soit ~140 Mo maximum par service ;
- rétention des événements de suivi : purge applicative
  `npm run db:purge-suivi` (cron) ;
- rétention bornée (FR-015) : purges planifiées à chaque contrôle des tâches
  (`/api/cron/verifier-taches`, 30 min) — audit ≥ 365 jours, événements canal
  180 j, livraisons webhook 90 j, exécutions d'automatisation 180 j,
  tentatives de connexion 30 j ; une purge en échec est journalisée
  (`retention.purge`) sans bloquer les autres ;
- ne jamais journaliser de secret : le logger masque les clés sensibles, et
  `SEED_*` doit être retiré après l'initialisation.

Commandes utiles :

```bash
docker compose --env-file .env.prod -f compose.prod.yml ps
docker compose --env-file .env.prod -f compose.prod.yml logs --since=1h web
docker compose --env-file .env.prod -f compose.prod.yml exec web \
  node -e "fetch('http://127.0.0.1:3000/api/ready').then(r=>r.text()).then(console.log)"
df -h /var/lib/docker
```

## Tâches planifiées : cadences, journal et corrélation

- **Cadences modifiables sans redéploiement** (FR-014) : `/supervision` →
  formulaire « Cadences des tâches (minutes) », une valeur par tâche. Une
  valeur vide rend la cadence du référentiel (`registre-taches.ts`) ; la borne
  est 1 min – 30 j. La cadence effective pilote à la fois l'affichage et le
  seuil d'absence (2×), avec un cache de 60 s.
- **Journal d'exécution consultable** (FR-001) : `/supervision/taches/<nom>`
  affiche les 50 dernières exécutions (début, durée, statut, déclencheur,
  compteurs, erreur). Les tâches sans route HTTP (`sauvegarde`,
  `restauration-controle`) y figurent via `/api/cron/journaliser-tache`.
- **Identifiant de requête partout** (FR-021) : chaque requête serveur —
  page staff, action de formulaire, cron, API — s'exécute dans un contexte
  ambiant ; ses lignes de journal (`journaux_applicatifs`) et sa ligne
  `executions_taches` portent le même `x-request-id`. La colonne « Requête » du
  journal d'une tâche renvoie à `/supervision/journaux?requestId=…`. Les
  planificateurs in-process produisent un identifiant par cycle
  (`planif-<nom>-<horodatage>`).
- **Canal d'alerte testable** (FR-003) : bouton de test dans `/supervision`
  (`envoyerAlerteTest`) ; sans `ALERTE_EMAIL` ou avec `EMAIL_ENABLED=false`, il
  répond « canal non configuré » au lieu de prétendre avoir envoyé.

## Checklist

- [ ] `SENTRY_DSN` configuré et erreur de test visible ;
- [ ] Uptime Kuma démarré, accessible seulement en tunnel SSH ;
- [ ] monitors `/api/health`, `/api/ready`, `/login`, `/api/health/systeme` ;
- [ ] notification testée (email ou ntfy) ;
- [ ] alerte sur `db: down`, `schema: pending` et `rls: unsafe` ;
- [ ] Prometheus démarré (par défaut), cible `lcd` en UP, jeton
      régénéré au déploiement, `lcd_compteurs_collectes 1` ;
- [ ] rotation des logs vérifiée (`docker inspect`) ;
- [ ] alerte critique du disjoncteur fournisseur testée (simuler le seuil
      d'échecs sur une affectation de recette, vérifier l'email et la pause) ;
- [ ] revue mensuelle des erreurs Sentry et des incidents.
