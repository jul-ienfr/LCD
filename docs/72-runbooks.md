# Runbooks V2 — index

```text
Statut : ACTIF
Propriétaire : exploitation
Dernière vérification : 2026-12-18
Remplace / remplacé par : -
Source de vérité : docs/ops/, docs/runbooks/, v2/
```

Les runbooks V1 (R-01 → R-11) ont été supprimés avec la V1 le 2026-12-04
et ne décrivent plus l'exploitation.

## Runbooks actifs

| Situation | Document |
|---|---|
| Déployer, migrer, sauvegarder, revenir en arrière | `docs/ops/runbook-production.md` |
| Installer un VPS de zéro | `v2/DEPLOIEMENT-VPS.md` |
| Sauvegardes et restauration de contrôle | `v2/BACKUPS.md` |
| Supervision, alertes, journaux | `v2/MONITORING.md` |
| Bascule V1 → V2 | `docs/ops/runbook-bascule.md` |
| OTA, channel manager, ICS | `v2/RUNBOOK-OTA.md` |
| Débloquer les gates externes | `docs/runbooks/debloquer-gates-externes.md` |
| Distribution temps réel | `docs/runbooks/distribution-temps-reel.md` |
| Export comptable | `docs/runbooks/runbook-export-comptable.md` |
| Fuite de token / compromission | `docs/runbooks/runbook-fuite-token.md` |
| Panne passerelle / restauration WireGuard | `docs/runbooks/runbook-panne-wg-restore.md` |
| Setup du lab REA (VM isolée) | `docs/runbooks/runbook-setup-lab-rea.md` |
| Vol de box / VPS / coffre | `docs/runbooks/runbook-vol-box-vps-vault.md` |
| Ajouter une langue, publier une vague i18n, revenir en arrière | `docs/runbooks/runbook-i18n-langue.md` |

## Règle

Un incident se traite avec le runbook actif, jamais avec un document V1
archivé. Si un runbook manque, on l'écrit après l'incident et on le lie ici.
