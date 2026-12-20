# Distribution : direct certifié ou via fournisseur

```text
Statut : ACTIF
Propriétaire : produit
Dernière vérification : 2026-12-06
Source : src/domain/fournisseur.ts, src/domain/canal.ts, src/domain/ari-diff.ts
```

## 1. Deux modes, jamais mélangés sur un même logement

| | Direct certifié | Via fournisseur |
|---|---|---|
| Qui vend | LCD (site, widget, lien direct) | Les OTA, par le channel manager |
| Prix et disponibilités | LCD fait foi | Le fournisseur fait foi côté OTA, LCD pousse |
| Réservations OTA | Aucune (sauf flux ICS en lecture) | Lues par API et webhooks |
| Risque de double vente | Maîtrisé par le calendrier LCD | Maîtrisé par la réconciliation et le buffer |
| Prérequis | Logement publié, copropriété vérifiée, prix | Fournisseur activé, logement affecté, mapping externe |

Un logement est soit **direct** (aucune affectation fournisseur), soit **délégué**
à un fournisseur. Le basculement passe par `AffecterFournisseur` /
`RetirerFournisseur` et laisse une trace d'audit. On ne pousse jamais deux
sources de vérité en parallèle sur le même logement.

## 2. Ce que LCD pousse (mode via fournisseur)

Selon les capacités déclarées du fournisseur (`CapacitesFournisseur`) :

- **Disponibilités** : jours libres, blocages, buffer après départ.
- **Tarifs** : prix par nuit du plan tarifaire, par canal si une règle de canal
  existe.
- **Restrictions** : séjour minimum/maximum, arrivée/départ autorisés,
  stop-sell.
- **Stop-sell global** : `tenants.ventes_suspendues` bloque la vente directe
  (page `/reserver`, checkout, API calendrier) ; côté canal, la restriction
  `stopSell` est incluse dans le push ARI.

Un fournisseur en `lecture_seule` ne reçoit aucun push : LCD importe seulement
ses réservations. Un fournisseur `partiel` ne reçoit que les capacités qu'il
déclare (`ecritureDisponibilites`, `ecritureTarifs`, `ecritureRestrictions`).

## 3. Ce que LCD tire

- Réservations OTA (pull périodique + webhooks quand le fournisseur les
  expose), avec déduplication par identifiant externe.
- Avis et messages uniquement si la capacité correspondante est déclarée.
- Aucune lecture de page OTA : pas de scraping, pas de contournement de CGU.

## 4. Garde-fous

- **Réconciliation** : `ReconcilierCanal` compare le calendrier LCD et le
  calendrier fournisseur, et signale les divergences (prix, disponibilité,
  réservation manquante) sans écraser silencieusement.
- **Alerte de silence** : le cron `sante-fournisseurs` classe chaque
  affectation en `ok`, `retard`, `erreur` ou `jamais` à partir de la dernière
  synchronisation ; une intégration muette est signalée, jamais considérée
  comme saine.
- **Disjoncteur** : après plusieurs échecs consécutifs, l'affectation est mise
  en pause automatique et rapportée à part.
- **Webhooks** : signature vérifiée quand le fournisseur la fournit,
  idempotence par `cle_idempotence`, rejeu sans double réservation.
- **Mapping** : `externalListingId` et, si plusieurs plans, `externalRatePlanId`
  sont obligatoires avant tout push de tarif.

## 5. Preuves attendues avant de dire « certifié »

1. Un test de contrat par fournisseur (capacités réellement exercées).
2. Une preuve sandbox datée : création d'une réservation, push prix < 2 min,
   stop-sell visible côté OTA, réconciliation sans divergence.
3. Un rapport de divergence connu et accepté (tolérance, fenêtre).

Tant que ces preuves ne sont pas faites, un fournisseur reste **déclaré** et
non **certifié**. Voir `specs/009-comblement-divergences/tasks.md`
(T175–T182).
