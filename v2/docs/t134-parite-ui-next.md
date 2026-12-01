# T134 — Sort de l'ancienne UI Next (`v2/src/app`)

## Question

Faut-il supprimer `v2/src/app` (ancienne application Next conservée comme
référence), ou la garder en lecture seule ? La réponse conditionne T111
(spec 003) et le §4 de l'ADR-06.

## Réponse

**Parité prouvée le 2026-12-01 : la suppression ne perd aucun écran.**
L'exécution reste planifiée **après la bascule**, comme le prévoit déjà
l'ADR-06 §4 : la référence sert encore de comparaison de comportement pendant
la recette du pilote.

## Preuve de parité

Comparaison mécanique des arbres de routes, groupes de routes `(public)`,
`(staff)` et `(voyageur)` retirés des deux côtés.

| Mesure | Next (`src/app`) | SvelteKit (`src/routes`) | Couverture |
| --- | --- | --- | --- |
| Pages (`page.*` → `+page.*`) | 71 | 128 | **71 / 71** |
| Routes API (`route.ts` → `+server.ts`) | 22 | 68 | **22 / 22** |

Aucune page ni route API de l'ancienne UI n'est sans équivalent. SvelteKit en
compte 57 pages et 46 endpoints de plus : la V2 ne recule sur aucune surface.

## Pages couvertes (71)

Toutes les entrées ci-dessous ont un `+page.svelte` correspondant dans
`src/routes`, mêmes segments dynamiques (`[id]`, `[token]`, `[slug]`).

**Public et comptes** : `/`, `/aide`, `/legales`, `/reserver`, `/login`,
`/mot-de-passe-oublie`, `/reinitialiser-mot-de-passe`, `/two-factor`,
`/offline`, `/preview/lecture-seule`.

**Staff** : `/hote` et ses 40 sous-écrans (`acces`, `annonce`, `assistant`,
`audit`, `avis`, `cautions`, `compta`, `compta/parametres`,
`compta/rapprochement`, `design`, `dispatch`, `entite`, `entretien`,
`etats-des-lieux`, `etats-des-lieux/[id]`, `extras`, `factures`,
`factures/[id]`, `formation`, `integrations`, `inventaire`, `logements`,
`logements/[id]`, `menage`, `menage/[id]`, `messages`, `missions`,
`objets-trouves`, `onboarding`, `phrases`, `planning`, `planning/import`,
`police`, `prix`, `proprietaires`, `questionnaires`, `recherche`, `rgpd`,
`securite`, `sinistres`, `stocks`, `tourisme`, `tranquillite`,
`utilisateurs`), puis `/journal`, `/secrets`, `/supervision`,
`/supervision/voir-comme`, `/systeme`.

**Autres rôles** : `/commercial`, `/commercial/prospects/[id]`, `/presta`,
`/proprio`, `/support`, `/support/[id]`, `/voyageur`, `/voyageur/police`.

**Pages à jeton** : `/contrat/[token]`, `/facture/[token]`,
`/questionnaire/[token]`.

## Routes API couvertes (22)

`/api/auth/[...all]`, `/api/calendrier/[logementId]`, les cinq crons
(`memoire`, `purge-police`, `relances`, `sync-ota`, `webhooks`), les sept
exports (`audit`, `factur-x`, `factures`, `modele-rapprochement`, `paiements`,
`reservations`, `tenant`), `/api/factures/[id]/factur-x`,
`/api/factures/[id]/pdf`, `/api/health`, `/api/ready`, `/api/stripe/webhook`,
`/api/telemetry`, `/api/voyageur/incident` et `/preview/quitter`.

## Ce que la suppression emporte

L'ancienne pile n'est référencée par aucun code actif : `svelte-check` la
vérifiait seulement par exclusion. Avec `src/app`, partent aussi :

- `src/components/*.tsx` (3 composants React, importés uniquement par `src/app`) ;
- `src/lib/auth.ts` (variante Better Auth `nextCookies`) ;
- `src/lib/session.ts` (garde `next/headers` + `next/navigation`) ;
- `src/lib/apercu.ts` (cookie via `next/headers`) ;
- `src/lib/auth-client.ts` (client Better Auth pour React) ;
- `src/proxy.ts` (middleware Next) ;
- `next.config.ts`, `eslint.config.mjs` (config Next, paquet `eslint` non
  installé) et `next-env.d.ts`.

Restent, parce qu'ils sont utilisés par la V2 : `src/lib/themes.ts`
(`design-site.ts` et deux tests), `src/lib/apercu-signature.ts`,
`src/lib/branding.ts`, `src/lib/env.ts`, `src/lib/feature-flags.ts`.

Les équivalents actifs existent déjà : `src/lib/server/auth.ts`,
`src/lib/server/session.ts` (`requireRole`, `requireSession`),
`src/lib/server/apercu.ts`, et le blocage des écritures en aperçu dans
`src/hooks.server.ts`.

## Exécution

À la bascule, après la recette :

```sh
git rm -r v2/src/app v2/src/components
git rm v2/src/lib/{auth,session,apercu,auth-client}.ts v2/src/proxy.ts \
       v2/next.config.ts v2/eslint.config.mjs
```

Puis retirer les exclusions correspondantes de `v2/tsconfig.json`
(`src/app`, `src/components/**/*.tsx`, `src/lib/{apercu,auth,session}.ts`,
`src/proxy.ts`, `next.config.ts`, `eslint.config.mjs`) et relancer
`npm run check`, `npm test`, `npm run build`.

La suppression est un simple `git revert` tant que le tag de bascule existe.
