# Architecture V2 — SvelteKit, PostgreSQL, multi-tenant

```text
Statut : ACTIF
Propriétaire : fondateur
Dernière vérification : 2026-12-18
Remplace / remplacé par : —
Source de vérité : v2/src/, v2/drizzle/, v2/compose.prod.yml, docs/80-stack-sveltekit.md
```

## Vue d'ensemble

```text
Navigateur
  │ HTTPS (Caddy, HSTS)
  ▼
SvelteKit 3 / Svelte 5 (adapter-node)  ── SMTP ──▶ fournisseur email
  │  hooks.server.ts : validation d'environnement, session, RLS
  │  routes /api/*   : health, ready, ICS, cron, webhooks
  ▼
PostgreSQL 18
  ├─ rôle propriétaire  lcd      : migrations uniquement
  └─ rôle applicatif    lcd_app  : runtime, soumis à la RLS
```

## Composants

| Composant | Choix | Référence |
|---|---|---|
| Framework | SvelteKit 3, Svelte 5, Vite 8 | `v2/package.json` |
| Styles | Tailwind CSS 4, thèmes publiés | `v2/src/lib/theme/` |
| Base | PostgreSQL 18, Drizzle ORM, 104 migrations | `v2/drizzle/` |
| Isolation | RLS multi-tenant, rôle `lcd_app` non propriétaire | `v2/drizzle/`, `npm run db:test-rls` |
| Auth | Better Auth, 2FA admin, cookie de langue | `v2/src/lib/server/auth*` |
| Emails | SMTP, templates localisés | `v2/src/lib/server/email*` |
| i18n | 18 locales, catalogues invité et staff côté serveur, registre unique | `v2/src/domain/langue.ts`, `v2/src/lib/i18n/` |
| Documents | PDF et Factur-X | `v2/src/lib/` |
| Tâches | ICS, fournisseurs, relances, pricing | `v2/src/lib/server/*scheduler*` |
| Déploiement | Docker Compose, Caddy, Uptime Kuma | `v2/compose.prod.yml` |
| Santé | `/api/health`, `/api/ready`, `/api/health/systeme` | `v2/src/routes/api/` |

## Contrats d'exploitation

- `/api/health` : liveness sans authentification, expose `version` (`LCD_VERSION`).
- `/api/ready` : base, schéma, RLS, rôle et version ; 503 si un contrôle échoue.
- Le runtime n'a **pas** `MIGRATION_DATABASE_URL` : les migrations tournent dans
  le conteneur `tools` avec le rôle propriétaire (`v2/compose.prod.yml`).
- L'environnement de production est validé au démarrage
  (`v2/src/lib/server/env-production.ts`) ; une erreur bloque le boot.
- `v2/scripts/preflight.ts` vérifie Node, secrets, base, RLS, migrations,
  disque et volume avant mise en service.

## Internationalisation (i18n)

- `src/domain/langue.ts` est le registre unique : 18 locales, nom natif, `dir`
  (`rtl` pour `ar` et `ur`), code `Intl`, vague, surfaces. Les listes de
  langues des pages, du sélecteur, des sitemaps et de `hooks.server.ts`
  (`<html lang dir>`) en découlent.
- Catalogues : `src/lib/i18n/catalogues/invite/<locale>.ts` (surface publique
  et voyageur) et `src/lib/i18n/catalogues/staff/<locale>.ts` +
  `domaines/` (staff). Chargés **côté serveur** ; les pages reçoivent `data.t`
  et n'importent aucun dictionnaire. Les façades `src/lib/i18n-*.ts`
  exposent `traductionsXxx(langue)`.
- Moteur : `src/lib/i18n/resoudre.ts` (`?lang=` → cookie →
  `Accept-Language` → `fr`, normalisation BCP-47), `message.ts` (ICU :
  interpolation, pluriels, nombres, dates), `formater.ts` (`Intl`).
- Repli : catalogue invité ou staff partiel fusionné par clé sur le français
  (`fusionnerSections`), couverture `couvertureStaff(code)` affichée en badge
  dans le sélecteur sous 100 %.
- Rendu : `Vary: Accept-Language, Cookie` sur les réponses publiques ;
  `canonical`, `hreflang` et `x-default` sur les pages publiques et sitemaps ;
  `en-XA` en développement uniquement (`pseudo-locale.ts`).
- Contrôles : `npm run i18n:parite`, `i18n:placeholders`, `i18n:emails`,
  `i18n:rtl`, `i18n:etat` (CI avant le build) ; export/import CSV pour la
  relecture native ; procédure dans `docs/runbooks/runbook-i18n-langue.md`.

## Tests

| Niveau | Commande |
|---|---|
| Types et lint Svelte | `npm run check` |
| Unitaire et intégration | `npx vitest run` |
| Migrations, RLS, ICS | `npm run db:test-migrations`, `db:test-rls`, `db:test-ics` |
| Bout en bout | `npm run test:e2e` |
| Préflight production | `npm run preflight` |

## Décisions liées

- `docs/80-stack-sveltekit.md` — ADR-008, stack SvelteKit.
- `docs/decisions/ADR-06-hebergement-production.md` — VPS Docker + Caddy.
- `v2/DEPLOIEMENT-VPS.md` — procédure d'installation.
