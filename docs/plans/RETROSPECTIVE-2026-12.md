# Rétrospective — comblement des divergences (décembre 2026)

Spec : `specs/009-comblement-divergences`. Plan : `docs/plans/PLAN-COMBLEMENT-DIVERGENCES-2026-12.md`.
Relevé de recette : `docs/ops/recette-2026-12/README.md`.

## Livré

| US | Contenu livré | Preuve principale |
|---|---|---|
| US1 | Réservation directe instantanée ou sur demande, échéancier, paiement Stripe, remboursements, relances | e2e réservation, remboursement, tests use cases |
| US2 | Caution par empreinte : autorisation, capture partielle, libération, reprise J-30/J-7, historique | e2e cautions, tests GererCaution |
| US3 | Import d'annonce (une à la fois), onboarding 7 étapes, pack messages, chrono | e2e import/onboarding |
| US4 | Saisons, prix par canal, last-minute, gap night, remise long séjour, plancher, prix par personne, capacité max | e2e pricing, tests tarification |
| US5 | Inbox WhatsApp : webhook signé, fils, médias décrits, fenêtre 24 h, modèles, opt-out, SLA 4 h, admin par espace | e2e inbox-whatsapp, RLS, tests contrat Meta |
| US6 | Guide : QR signé, PDF, recommandations, message à l'hôte, hors ligne, isolation | e2e guide-qr-pdf |
| US7 | Avis externes importés (extranet), réponse, moyennes ; demandes J+1/J+7 | e2e avis, cron-demandes-avis |
| US8 | Widget thémé, comparateur direct/OTA, blog, FAQ, villes | e2e widget, tarifs, site-blog-faq |
| US9 | Multi-PSP Stripe/BTCPay, crypto et comptabilité, prix par canal poussé, mapping plans, stop-sell, réconciliation | tests paiements, synchronisation, export comptable |
| US10 | PWA installable, push web VAPID, guide hors ligne | e2e PWA/push (clés réelles manquantes) |
| US11 | 8 modules de formation, calculateur, tableau et page publique de conformité sourcés | e2e formation, tarifs, conformite-publique |

## Écarts assumés

- `conformite_logements` : table non créée, le tableau lit les sources existantes (T203).
- Messages OTA : aucun fournisseur iCal n'expose le messaging ; `messages_canal` et
  l'inbox sont prêts, rien n'est simulé (T116).
- Flags de fonctionnalité de la spec : remplacés par les modules par tenant existants,
  plus sûrs (aucun flag écrit = rien de fermé).

## Blocages externes restants

Compte Stripe sandbox, compte Meta WhatsApp + templates, comptes fournisseurs OTA,
compte Stancer, sandbox BTCPay, build Capacitor, validation experte-comptable,
preuve humaine d'onboarding < 30 min, relecture juridique de la conformité.

## Leçons

1. Les migrations manuelles doivent être rejouées après chaque ajout : un
   `--> statement-breakpoint` dupliqué a fait échouer 0145 en silence avant que
   le test RLS ne révèle l'absence des tables. `db:test-rls` est le garde-fou.
2. Les tests e2e qui écrivent en base doivent créer leur configuration puis la
   supprimer ; la résolution de tenant passe par `users`, pas par « premier tenant ».
3. Les refactors i18n concurrents peuvent déplacer des imports hors du `<script>`
   Svelte ; `npm run check` le voit, la suite Vitest non.
4. Toute fonctionnalité « externe » doit être livrée avec un mode dégradé
   explicite (`MODELE_REQUIS`, `CANAL_INDISPONIBLE`), jamais un faux succès.
