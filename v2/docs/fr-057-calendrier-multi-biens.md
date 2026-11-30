# FR-057 — Calendrier multi-biens et déplacement d'un séjour

## Portée

FR-057 était une option produit différée (T-14). Elle est désormais
implémentée, sans changer le comportement par défaut : la vue par logement
reste la vue d'entrée, et la vue multi-biens s'active par un lien explicite.

## Vue multi-biens

`construireVueMultiBiens` (`src/domain/planning-vue.ts`) produit une ligne par
logement et une cellule par jour du mois :

- un séjour occupe les nuits `[debut, fin)`, jamais le jour de départ ;
- un blocage OTA marque la journée indisponible sans masquer un séjour déjà
  confirmé ;
- les séjours d'une même journée sont triés par début puis référence ;
- la vue respecte le filtre de zone de l'écran planning.

La vue est accessible par `?vue=multi` ; un lien bascule entre « Vue par
logement » et « Vue multi-biens ». Elle est en lecture seule : le déplacement
se fait dans la vue par logement.

## Déplacement d'un séjour

Deux chemins partagent la même validation serveur :

1. **Glisser-déposer** : un séjour de la grille se glisse sur une autre date ;
   la durée est conservée et la nouvelle fin est calculée.
2. **Formulaire « Déplacer »** : accessible au clavier et sans JavaScript,
   présent sous chaque réservation de la liste du mois.

`validerDeplacement` refuse :

- une date invalide (`2026-02-31`) ;
- un chevauchement avec un autre séjour non annulé du même logement ;
- un chevauchement avec un blocage OTA du même logement.

Le séjour déplacé est exclu de sa propre comparaison. Les séjours annulés ne
bloquent pas. Un déplacement depuis un autre tenant est refusé
(`RESERVATION_INTROUVABLE`).

`DeplacerReservation` (`src/application/use-cases/deplacer-reservation.ts`)
charge les séjours et blocages chevauchant la cible, valide, puis met à jour
uniquement `debut` et `fin`. L'action serveur journalise
`reservation.deplacer` et planifie la synchronisation fournisseur.

## Tests

- `tests/domain/planning-vue.test.ts` : 13 cas (grille, nuits, blocages,
  tri, chevauchements, dates, annulations).
- `tests/application/deplacer-reservation.test.ts` : 5 cas (déplacement,
  chevauchement, blocage, autre tenant, date invalide).

Aucune migration : la fonctionnalité s'appuie sur les tables `reservations` et
`blocages` existantes, sous RLS.
