# ADR-09 — Mobile : PWA d'abord, Capacitor ensuite

```text
Statut : ACCEPTÉ
Date : 2026-12-06
Décideur : produit
Source : spec 009, US10 ; décision D11
```

## Contexte

LCD est utilisé sur le terrain : ménage, états des lieux, pointage de missions,
ouverture de portes, messages. Les utilisateurs ont des téléphones Android et
iOS, souvent avec un réseau faible dans les logements. Deux options étaient
ouvertes : une application native dès le départ, ou une PWA installable.

Contraintes :

- une seule base de code et une seule équipe ;
- pas de publication sur les stores au premier lot ;
- le hors-ligne doit fonctionner pour le guide et le pointage ;
- les notifications sont souhaitées mais ne doivent pas bloquer l'usage ;
- l'app doit rester accessible sans installation.

## Décision

1. **Phase 1 — PWA** : le site staff et voyageur est installable (`manifest.webmanifest`,
   service worker, icônes, `display: standalone`). Le service worker sert un
   cache réseau-d'abord pour les pages publiques et le voyageur, jamais pour
   l'API, l'authentification, le staff ou les factures. Le pointage et les
   écritures rejouables passent par une file locale avec référence stable.
2. **Phase 2 — Capacitor** : une fois les parcours stabilisés et un besoin natif
   prouvé (push fiable sur iOS, caméra pour les états des lieux, stockage
   durable), la même application web est empaquetée avec Capacitor. Aucun écran
   n'est réécrit : l'enveloppe charge les mêmes routes et ajoute les ponts
   natifs.
3. **Pas de réécriture native** dans un autre langage tant que la PWA couvre
   l'usage. Une application native séparée doublerait le coût de maintenance
   sans bénéfice mesuré.

## Conséquences

- Le manifeste et le service worker sont versionnés ; toute page sensible est
  exclue du cache.
- Les notifications web sont proposées quand le navigateur les accepte ; un
  refus ne retire aucune fonctionnalité.
- Le push web sur iOS reste limité : c'est l'un des déclencheurs de la phase
  Capacitor, avec la caméra.
- Les tests e2e couvrent le cache, le fallback hors ligne et l'exclusion des
  routes sensibles (`e2e/pwa.spec.ts`).
- La phase 2 exige une revue de sécurité des ponts natifs (stockage, caméra,
  notifications) avant publication.

## Alternatives écartées

- **Application native immédiate (Flutter/React Native)** : coût double,
  publication store, équipe non dimensionnée.
- **Wrapper WebView maison** : pas de push fiable, pas de caméra, maintenance
  de ponts à la main.
- **Pas de hors-ligne** : inutilisable dans les logements sans réseau, alors
  que le guide et le pointage sont précisément des usages terrain.
