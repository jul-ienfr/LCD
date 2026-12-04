# AGENTS.md — Location courte durée (LCD)

## Rôle de l'assistant

Cet assistant est dédié exclusivement à LCD. Le dépôt de référence est
`C:\Users\julie\Desktop\Location courte duree`. Le dépôt `opencode-proxy-one`
et la flotte proxy free sont hors sujet : ne pas y travailler, même pour
« vérifier » ou « tester ».

## Périmètre actif : V2

La version en cours de développement est `v2/` (SvelteKit 3 + Svelte 5 +
Tailwind 4 + Better Auth + Drizzle/Postgres, Mailpit local). L'UI Next.js
héritée dans `v2/src/app` et `v2/src/components/*.tsx` sert uniquement de
référence de parité : elle est exclue du build et ne doit pas être importée.

## V1 supprimée (2026-12-04)

La V1 a été retirée du dépôt et de l'historique git : `deploy/`, `lab/`,
`web/`, `custom/`, `replica/` et `docs/archive/v1/`. Ne pas la recréer, ni la
relancer, ni réintroduire ses scripts. Les seules sources V1 conservées sont
les données de migration dans `v2/data/migration-v1/`.

`homeassistant/` et `homeassistant-marketplace/` sont conservés : la V2 pilote
des box Home Assistant (specs 007 et 008).

## À ne jamais supprimer

`homeassistant/`, `homeassistant-marketplace/`, `v2/data/migration-v1/` et
`docs/`, ainsi que leurs données, sans accord explicite de l'utilisateur.

## Hors périmètre

Ne pas arrêter l'infra sans rapport : Docker Desktop, conteneurs `v2-*`,
`opencode-vpn-*`, serveur proxy opencode :4000.
