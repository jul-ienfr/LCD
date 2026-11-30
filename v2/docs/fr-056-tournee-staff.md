# FR-056 — Optimisation d'itinéraire staff

## Principe

La V2 ne stocke pas de coordonnées GPS. L'ordonnancement d'une tournée
s'appuie sur ce qui est déjà fiable et sous RLS :

- la **zone opérationnelle** du logement (FR-051) ;
- l'**adresse** normalisée (casse, accents, ponctuation ignorés) ;
- l'**heure de rendez-vous** de la mission, quand elle est fixée ;
- la **durée prévue** par type (ménage 120 min, maintenance 60, accueil 30,
  autre 60), surchargée par `missions.duree_prevue_minutes` si renseignée.

Les coûts de trajet sont des estimations explicites et configurables :

| Situation | Coût par défaut |
| --- | --- |
| même adresse normalisée | 0 min |
| même zone | 10 min |
| zones différentes | 30 min |
| zone inconnue | 20 min |

## Algorithme

`optimiserTournee` (`src/domain/tournee.ts`) :

1. trie les rendez-vous à heure fixe par heure, puis zone, puis identifiant ;
2. avant chaque rendez-vous, insère les visites souples qui **finissent et
   laissent le temps de rejoindre** le rendez-vous ; elles sont choisies au
   plus proche (même adresse, puis même zone) ;
3. place le rendez-vous, en signalant un retard si l'arrivée estimée le
   dépasse ;
4. après le dernier rendez-vous, enchaîne les visites restantes au plus proche
   voisin.

Le résultat est déterministe : à coût égal, `logementId` puis `id` départagent.
Les heures sont calculées depuis `heureDebut` (08:00 par défaut) et peuvent
dépasser minuit (`25:10`).

## Écran

`/hote/missions/tournee` :

- date (défaut : aujourd'hui à Paris) et filtre prestataire ;
- pour chaque étape : ordre, type, référence, logement, zone, adresse,
  prestataire, arrivée, départ, trajet, badge « En retard » ;
- résumé : fin estimée, total des trajets, nombre de retards.

L'écran est accessible depuis `/hote/missions`. Il est en lecture seule :
aucune mission n'est réordonnée en base, l'ordre proposé reste une aide à la
décision.

## Limites assumées

- Pas de géocodage ni d'API d'itinéraire : les temps sont des estimations
  par zone, pas des temps Google Maps.
- Les missions annulées sont exclues ; les missions terminées restent
  visibles pour la journée.
- Aucune migration : les données existantes suffisent.

## Tests

`tests/domain/tournee.test.ts` — 9 cas : même adresse, changement de zone,
rendez-vous fixe respecté, visite souple insérée ou reportée, retard,
durée par défaut, heure invalide, déterminisme, tournée vide.
