# Contract — Pricing (saisons, canal, last-minute, gap night)

```text
Statut : CONTRAT PROPOSÉ
Version : 1
Source : specs/009-comblement-divergences/spec.md US4
```

## But

Calculer un prix unique et explicable, utilisé par le site, le devis et le push canal.

## Endpoints

| Méthode | Route | Rôle |
|---|---|---|
| GET/POST | `/hote/prix/saisons` | lister/créer une saison |
| POST | `/hote/prix/saisons/[id]/supprimer` | supprimer avec confirmation |
| POST | `/hote/prix/canaux` | règle fixe ou pourcentage par canal |
| POST | `/hote/prix/last-minute` | règle last-minute |
| POST | `/hote/prix/gap-night` | autoriser une nuit isolée |
| GET | `/api/prix?logement=&debut=&fin=` | prix calculé (lecture) |

## Ordre de calcul

```
prixNuit
  × multiplicateur saison
  × (1 + règle canal)
  × (1 − remise last-minute si conditions)
  = max(plancher, arrondi)
```

- La taxe de séjour est ajoutée après, jamais avant.
- Le prix par personne est ajouté après le prix de base.
- Le gap night ne s'applique que si le buffer et les restrictions le permettent.

## Invariants

1. Une date appartient à zéro ou une saison active ; un chevauchement est refusé ou ordonné par priorité.
2. Une règle canal ne modifie jamais le prix du site direct.
3. Un last-minute ne descend jamais sous le plancher.
4. Un gap night ne contourne jamais le buffer ménage.
5. Le prix calculé est tracé (saison, canal, last-minute, plancher).
6. Le site public et le push utilisent le même calcul.

## Erreurs

| Code | HTTP | Sens |
|---|---|---|
| `SAISON_CHEVAUCHE` | 409 | dates déjà couvertes |
| `REGLE_INVALIDE` | 400 | pourcentage/montant hors bornes |
| `GAP_CONFLIT` | 409 | buffer ou réservation |

## Tests

- Domaine : ordre de calcul, arrondis, plancher, chevauchement.
- Application : créer/modifier/supprimer une saison, pousser un prix.
- E2E : 3 saisons + Airbnb +2 % + last-minute −10 % + gap night.
