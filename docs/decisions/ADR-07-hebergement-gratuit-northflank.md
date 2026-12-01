# ADR-07 — Hébergement gratuit de la phase de test (Northflank Sandbox)

```text
Statut : PROPOSÉ — à contresigner par l'exploitant
Propriétaire : fondateur
Date : 2026-05-15
Remplace / remplacé par : ADR-06 pour la phase de test uniquement
Feature : specs/005-mise-en-production (T003, T004, T040-T049)
Source de vérité : ce document + tests/ops/ + docs/ops/runbook-northflank.md
```

- **Décideur** : exploitant LCD (fondateur)
- **Portée** : phase de test, 1 à 2 logements, avant le premier encaissement réel
- **Non-portée** : la production commerciale, qui reste sous ADR-06 (VPS payant)

## Contexte

L'ADR-06 retenait un VPS Docker à 5-15 €/mois. L'exploitant demande une cible
**gratuite** pour la phase de test, carte bancaire acceptée, sans exclure une
migration ultérieure vers du payant.

Trois contraintes de la V2 éliminent la majorité des paliers gratuits :

1. **Processus long** — les planificateurs ICS et fournisseurs tournent
   in-process ; un hébergement serverless ou à mise en veille les coupe.
2. **PostgreSQL persistant** — 122 migrations Drizzle, RLS, rôle applicatif.
3. **Volume de fichiers** — photos de preuve et de référence par logement.

### Offres évaluées le 2026-05-15

| Offre | Gratuit | Carte | Always-on | Base | Verdict |
| --- | --- | --- | --- | --- | --- |
| **Northflank Sandbox** | 20 $/mois de ressources | requise | **oui** | addon inclus | **retenu** |
| alwaysdata Free | à vie | non | non (30 min) | 1 Go partagé | repli |
| Oracle Cloud Free | à vie | oui | oui | à installer | **écarté** — création de compte impossible |
| Render Free | oui | non | non (15 min) | **expire à 30 j** | écarté |
| Koyeb Free | 5 h/mois | non | non | 1 Go | écarté |
| Railway Free | 1 $/mois | non | non | limité | écarté |
| Fly.io Free | 5 $/mois | oui | coût > crédit | 4 $/mois | écarté |
| Cloudflare Containers | aucun | — | — | — | écarté |
| Supabase Free | 500 Mo | non | pause 7 j | base seule | complément possible |

## Décision

### 1. Cible : Northflank Sandbox, un projet, deux services

| Élément | Choix |
| --- | --- |
| Plateforme | Northflank Cloud, plan **Developer Sandbox** |
| Région | `europe-west` (UE) |
| Service applicatif | conteneur `web`, image du `Dockerfile` (adapter-node) |
| Plan de calcul | `nf-compute-20` — 0,2 vCPU, 512 Mo — **5,40 $/mois** |
| Base | addon PostgreSQL Northflank, 10 Go de disque |
| Fichiers | volume persistant monté sur `/var/lib/lcd/photos` |
| TLS / domaine | domaine personnalisé + certificat automatique |
| Plafond | crédit mensuel de **20 $**, alerte de dépense activée |

**Budget vérifié** (API publique Northflank, 2026-05-15) :

| Poste | Coût mensuel |
| --- | --- |
| `web` en `nf-compute-20` | 5,40 $ |
| PostgreSQL (addon) | ≈ 10-13 $ |
| Volume 5 Go | ≈ 0,60 $ |
| **Total** | **≈ 16-19 $** |

Le crédit de 20 $ couvre donc la pile complète. Une marge étroite subsiste :
si la base dépasse son plan, réduire le volume ou passer `web` en
`nf-compute-10` (2,70 $) avant d'envisager un dépassement facturé.

### 2. Ce que la plateforme ne fait pas, et le contournement

- **`compose.prod.yml` n'est pas utilisé tel quel** : Northflank orchestre
  lui-même les services. Le fichier reste la référence pour la cible ADR-06.
- **Migrations** : exécutées par un **job** Northflank ponctuel (`tools`),
  jamais par le service `web`, conformément à la règle « le runtime n'a jamais
  la connexion owner ».
- **Caddy disparaît** : TLS et routage sont assurés par la plateforme.
- **Uptime Kuma** : remplacé par le moniteur externe GitHub Actions déjà codé
  (`.github/workflows/v2-moniteur-externe.yml`), qui sonde depuis l'extérieur.
- **Sauvegardes** : `v2-backup.yml` continue de produire l'archive chiffrée ;
  la copie hors-site reste un artefact GitHub privé (déjà implémenté).

### 3. Limites assumées

- Northflank indique que son plan gratuit **ne doit pas servir une application
  de production**. Cette phase de test entre dans le cadre annoncé ; la
  commercialisation exige un passage à l'ADR-06.
- **Mono-instance**, comme l'ADR-06.
- **Crédit non cumulable** : un mois sous-utilisé ne reporte rien.
- La plateforme peut faire évoluer son offre ; la décision est datée et
  révisable.

### 4. Critères de sortie vers une cible payante

Basculer sous ADR-06 (VPS) dès que l'un de ces seuils est franchi :

1. premier encaissement réel d'un séjour ;
2. plus de 2 logements actifs ;
3. dépassement du crédit deux mois de suite ;
4. besoin d'un second addon (cache, file managée).

## Conséquences

**Positives**

- coût nul en phase de test, avec carte bancaire acceptée ;
- always-on réel : pas de mise en veille, pas de premier visiteur pénalisé ;
- domaine personnalisé et TLS sans configuration ;
- PostgreSQL managé, donc sauvegardes de la plateforme en complément des nôtres.

**Négatives**

- deux cibles d'hébergement à maintenir documentées (ADR-06 et ADR-07) ;
- le `compose.prod.yml` n'est pas la vérité d'exécution sur cette cible ;
- dépendance à un crédit mensuel plutôt qu'à un plan gratuit permanent.

## Mise en œuvre

1. Contresigner cet ADR (case ci-dessous).
2. Créer le compte et le projet Northflank, région `europe-west`.
3. Provisionner l'addon PostgreSQL et le volume photos.
4. Créer le job de migration (`tools`) et le service `web`.
5. Renseigner les variables de `v2/.env.prod.example` dans les secrets du projet.
6. Dérouler `docs/ops/runbook-northflank.md`.
7. Vérifier `/api/ready`, un e-mail réel, une sauvegarde restaurée, une alerte.

## Signature

- [ ] J'accepte la cible **Northflank Sandbox** pour la phase de test.
- [ ] Je confirme que la phase de test n'est pas un usage commercial rémunéré.
- [ ] Je confirme le nom de domaine : ______________________
- [ ] Je confirme le fournisseur SMTP : ______________________
- [ ] Je fixe le plafond d'alerte de dépense à ______ $/mois (défaut : 20).

## Révision

À revoir au premier encaissement, au-delà de 2 logements, ou si Northflank
modifie son plan Sandbox.
