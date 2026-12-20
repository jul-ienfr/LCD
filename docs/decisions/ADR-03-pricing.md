# ADR-03 — Revenue management

- **Statut** : Proposé — à signer en L0 après test API
- **Date** : 2026-11-06
- **Décideur** : fondateur LCD
- **Feature** : `specs/002-parite-lodgify`
- **Portée** : recommandations de prix, explication, application bornée

## Contexte

LCD a trois stratégies fixes (`remplissage -8 %`, `équilibre 0`, `revenu
+10 %`). Lodgify s'appuie sur Beyond : quotidien, 18 mois, facteurs de marché.
Un moteur de pricing crédible demande des données et des années ; ce n'est pas
le métier de LCD.

## Décision proposée

**PriceLabs en pilote**, **Beyond en alternative**, via un port `Pricing`.
LCD importe des recommandations, les explique, les applique dans des bornes et
pousse les prix via le fournisseur de distribution. **Aucun algorithme de
marché maison.**

## Options évaluées

| option | données | API | coût/logement | explicabilité | verdict |
| --- | --- | --- | --- | --- | --- |
| **PriceLabs** | marché, events, demande | oui | moyen | bonne | **pilote** |
| **Beyond** | marché, events | à vérifier | moyen+ | bonne | **alternative** |
| Moteur interne | historique LCD | non | nul | faible | rejeté |
| Prix fixes actuels | aucune | — | nul | — | repli |

## Critères de décision

1. API documentée : import 18 mois, facteurs, webhooks.
2. Qualité sur les marchés FR (littoral, montagne, ville).
3. Coût par logement et par mois, refacturable.
4. Explicabilité : facteurs et impact en euros.
5. Contrat de revente et droit d'afficher les recommandations.
6. Fallback si partenaire indisponible.
7. Pas de dépendance exclusive : port + adapter remplaçable.

## Conséquences

- Le prix reste décidé par l'humain : mode brouillon par défaut.
- Les bornes min/max sont obligatoires avant activation.
- Un override manuel gagne toujours sur la recommandation.
- Le job quotidien n'applique rien sans activation explicite.
- En cas de panne, les prix existants restent inchangés et une alerte est créée.
- Le coût est refacturé, plafonné, audité trimestriellement.

## Preuves à joindre avant signature

- [ ] Import de 30 jours de recommandations sur un logement test.
- [ ] Facteurs affichés et compréhensibles par un non-technicien.
- [ ] Application + push canal vérifiés.
- [ ] Override manuel respecté.
- [ ] Panne partenaire : aucun prix modifié.
- [ ] Grille de coût et simulation de marge.

## Plan de retrait

1. Désactiver le flag `pricing`.
2. Conserver les prix appliqués et l'historique.
3. Revenir aux trois stratégies internes.
4. Résilier le partenaire et exporter les recommandations.

## Références

- `specs/002-parite-lodgify/contracts/pricing.md`
- `docs/analyses/LODGIFY-VS-LCD-2026-11.md` §Tarifs

## Amendement 2026-12-06 — saisons, canal et last-minute

Décision complémentaire (spec 009, US4) :

1. Une **saison** remplace le prix de base sur sa période, fin exclue. Elle
   peut viser un logement ou tout le tenant (`logement_id` null). La priorité
   la plus haute gagne ; à priorité égale, la saison du logement prime sur la
   globale, puis la date de début la plus récente.
2. Une **règle de canal** ajuste le prix en points de base (`regle`) ou impose
   un prix fixe (`fixe`), réglable par canal et par logement.
3. Une **règle last-minute** applique une remise aux nuits futures dans sa
   fenêtre (0 à 60 jours) ; elle ne s'applique jamais à une nuit passée.
4. Ordre de calcul : base → saison → canal → last-minute → plancher. Le prix
   final ne descend jamais sous le plancher.
5. Le même calcul sert au devis direct et à l'aperçu public : le prix affiché
   est celui qui sera facturé. Le prix poussé vers un fournisseur suit le même
   ordre dès que son adaptateur expose les règles de canal.

Complément 2026-12-06 :

- Une **gap night** est une nuit libre isolée entre deux séjours ; elle reçoit
  la remise de la règle dont la fenêtre couvre la longueur du trou.
- Une **remise long séjour** s'applique à partir d'un palier de nuits ; le
  palier le plus haut atteint gagne, puis la remise la plus forte.
- Un **plancher par logement** borne le prix final, après toutes les remises.
- Une **règle de prix par canal** ne s'applique au push fournisseur que si le
  `external_listing_id` du canal correspond au `externalRatePlanId` poussé ;
  aucun canal n'est mappé au hasard.
- Ordre complet : base → saison → canal → last-minute → gap night → remise
  long séjour → plancher.
