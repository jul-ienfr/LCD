# Implementation Plan: Comblement des divergences face aux alternatives 2026-12

```text
Statut : PLAN — proposé, non exécuté
Propriétaire : produit
Dernière vérification : 2026-12-05
Remplace / remplacé par : —
Source de vérité : specs/009-comblement-divergences/spec.md
```

**Branch**: `009-comblement-divergences` | **Date**: 2026-12-05 | **Spec**: [spec.md](./spec.md)

**Input**: Feature specification from `specs/009-comblement-divergences/spec.md`

## Summary

Combler les écarts entre LCD V2 et les alternatives analysées, sans cloner leurs produits. Le plan suit l'ordre du risque : d'abord **encaisser et sécuriser l'argent** (paiement direct, caution), ensuite **réduire le time-to-value** (import, onboarding, inbox), puis **différencier** (pricing, guide, avis), enfin **distribuer et vendre** (site, canaux certifiés, mobile, académie, conformité).

Le constat central : plusieurs briques sont déjà codées mais **non branchées**. `ReserverDirect`, `PayerEcheance` et `GererCaution` existent ; aucune route ne les appelle. Le webhook Stripe ne traite que `checkout.session.*` et les litiges. Le premier lot est donc un lot de **câblage et de preuve**, pas de reconstruction.

## Technical Context

**Language/Version**: TypeScript 5.x, Svelte 5, SvelteKit 3, Node 22+

**Primary Dependencies**: Drizzle ORM, PostgreSQL 18, Better Auth, Tailwind 4, Stripe, Brevo, WhatsApp Cloud API, Vitest, Playwright, `qrcode` (à ajouter), Web Push (VAPID)

**Storage**: PostgreSQL, migrations additives expand/backfill/contract ; S3-compatible pour les médias WhatsApp et les photos

**Testing**: Vitest (domaine, application, adapters), Playwright (e2e js et sans-js), `svelte-check`, `db:check`, `db:test-rls`, tests de contrat fournisseurs

**Target Platform**: serveur Node (`adapter-node`), navigateurs modernes, PWA installable, puis enveloppe Capacitor (mêmes écrans) en seconde phase

**Project Type**: application web mono-repo (`v2/`)

**Performance Goals**: webhook Stripe p95 < 2 s ; push canal p95 < 2 min ; page publique < 1 s serveur ; guide QR < 3 s sur 4G ; budget JS voyageur < 50 Ko gzip, staff < 200 Ko

**Constraints**: HTML-first, `csr = false` public/voyageur, RLS tenant, idempotence, migrations immuables, aucun secret dans Git, 6 langues, zéro scraping OTA

**Scale/Scope**: 20–50 conciergeries, 1 000–10 000 logements, 11 histoires, ~86 exigences fonctionnelles, 10 lots, 4 vagues

## Constitution Check

*GATE: Must pass before Phase 0. Re-check after Phase 1.*

| Principe | Respect | Preuve prévue |
|---|---|---|
| I. Périmètre V2 | OUI | uniquement `v2/`, `specs/`, `docs/` ; aucun retour V1/`replica/` |
| II. HTML-first / domaine pur | OUI | routes publiques `csr = false` ; Stripe/WhatsApp/QR derrière des ports ; `src/domain` sans import infrastructure |
| III. Sécurité tenant | OUI | `tenant_id` session, `withTenant()`, RLS, HMAC liens, scopes API, secrets au coffre |
| IV. Qualité vérifiable | OUI | chaque lot a tests, plan de retrait, doc, `check`/`test`/`build`/`db:check` |
| V. Accessibilité et i18n | OUI | dictionnaires typés 6 langues, `role="alert"`, cibles 44 px, `Intl` |
| Contrainte argent | OUI | quatre yeux au-dessus du seuil, idempotence, audit de chaque capture/remboursement |

**Violations** : aucune. La complexité ajoutée est l'intégration de trois fournisseurs externes (Stripe, Meta, OTA) ; elle est justifiée par le refus de construire un PSP, un réseau OTA ou un réseau social.

## Project Structure

### Documentation

```text
specs/009-comblement-divergences/
├── spec.md
├── plan.md
├── research.md
├── decisions.md
├── data-model.md
├── quickstart.md
├── contracts/
│   ├── paiement-direct.md
│   ├── caution-empreinte.md
│   ├── import-annonce.md
│   ├── pricing.md
│   ├── whatsapp.md
│   ├── messagerie-ota.md
│   ├── guide.md
│   ├── avis.md
│   ├── widget-site.md
│   ├── fournisseur-canal.md
│   └── mobile-pwa.md
├── checklists/
│   └── requirements.md
└── tasks.md
```

### Source Code

```text
v2/src/domain/
├── paiement-reservation.ts        # acompte, solde, caution, remboursement
├── caution.ts                     # existant, états et transitions
├── saison.ts                      # nouveau : saisons nommées
├── regle-prix-canal.ts            # nouveau : prix par canal
├── regle-last-minute.ts           # nouveau : last-minute, gap night
├── guide-voyageur.ts              # existant, sections + recommandations
├── avis.ts                        # existant, + avis externes
├── conformite-logement.ts         # nouveau : obligations par logement
└── mobile.ts                      # nouveau : capacités PWA/push

v2/src/application/ports/
├── paiement.ts                    # existant, empreinte/capture/remboursement
├── caution-repository.ts          # existant
├── echeances-paiement-repository.ts
├── saison-repository.ts           # nouveau
├── regle-prix-repository.ts       # nouveau
├── message-canal-port.ts          # nouveau : WhatsApp/OTA
├── avis-externe-repository.ts     # nouveau
├── guide-repository.ts            # existant, + recommandations
├── widget-config-repository.ts    # nouveau
└── push-subscription-repository.ts # nouveau

v2/src/application/use-cases/
├── reserver-direct.ts             # existant, à brancher
├── payer-echeance.ts              # existant, à brancher
├── gerer-caution.ts               # existant, à exposer
├── rembourser-paiement.ts         # nouveau
├── importer-annonce.ts            # nouveau
├── calculer-prix.ts               # étendu (saisons, canal, last-minute)
├── recevoir-whatsapp.ts           # nouveau
├── envoyer-message-canal.ts       # étendu
├── publier-guide.ts               # étendu (QR, recommandations)
├── importer-avis.ts               # nouveau
├── demander-avis.ts               # nouveau
└── verifier-conformite.ts         # nouveau

v2/src/infrastructure/adapters/
├── paiement-stripe.ts             # étendu payment_intent
├── whatsapp-cloud.ts              # étendu entrant, templates, médias
├── fournisseurs/*.ts              # messaging si exposé
├── qr-code.ts                     # nouveau
├── web-push.ts                    # nouveau
└── stockage-s3.ts                 # existant, médias

v2/src/routes/
├── reserver/[ref]/checkout/+server.ts   # branché sur PayerEcheance
├── reserver/[ref]/+page.server.ts       # affiche échéances et paiements
├── hote/cautions/+page.server.ts        # actions empreinte/capture/libération
├── hote/avis/+page.server.ts            # avis externes et réponses
├── hote/import/+page.server.ts          # import assisté
├── hote/logements/[id]/guide/+page.*    # QR, recommandations
├── hote/prix/+page.*                    # saisons, canal, last-minute
├── hote/messages/fils/[id]/+page.*      # WhatsApp/OTA
├── hote/formation/+page.*               # 8 modules
├── hote/conformite/+page.*              # nouveau tableau
├── guide/[token]/+page.*                # recommandations, contact
├── api/whatsapp/webhook/+server.ts      # nouveau
├── api/stripe/webhook/+server.ts        # étendu payment_intent
├── api/widget/+server.ts                # modes bouton/flottant
└── tarifs/+page.*                       # calculateur public

v2/src/lib/
├── server/feature-flags.ts        # flags par module
├── i18n-*.ts                      # 6 langues
└── components/ui/                 # QR, comparateur, widget
```

**Structure Decision**: application web unique `v2/`, domaine pur + ports + adapters. Les fournisseurs externes restent derrière des ports ; aucune route n'importe Stripe, Meta ou un SDK OTA directement.

## Phases

### Phase 0 — Recherche et décisions (bloquant)

1. **Stripe** : confirmer `PaymentIntent` + `capture_method=manual` pour la caution, `Checkout` pour l'acompte/solde, et la politique d'expiration (7 jours). Décider le mode `SetupIntent` si la caution doit survivre à l'arrivée.
2. **WhatsApp** : compte Meta, numéro, modèles approuvés, webhook, fenêtre 24 h, médias, opt-in.
3. **OTA messaging/reviews** : vérifier Beds24 et Channex (endpoints, scopes, rate limits). Si absent, marquer EXTERNE et ne pas construire.
4. **Import d'annonce** : vérifier les CGU Airbnb/Booking ; choisir import assisté (copier-coller) ou API autorisée. Pas de scraping.
5. **Saisons/gap night** : choisir le modèle (saison nommée au-dessus des prix par date, ou plage étiquetée) et la priorité en cas de chevauchement.
6. **Mobile** : décider PWA + push (recommandé) ou Capacitor ; documenter le gate.
7. **QR/PDF** : choisir la lib QR (MIT) et le rendu PDF existant.

**Gate 0** : décisions écrites dans `research.md`, aucune ligne de code métier avant.

### Phase 1 — Design et contrats

- `data-model.md` : tables, colonnes, index, migrations.
- `contracts/` : 11 contrats (paiement, caution, import, pricing, WhatsApp, OTA, guide, avis, widget, fournisseur, mobile).
- `quickstart.md` : scénarios de recette pilotes.
- Mise à jour de `specs/002-parite-lodgify/matrice-fr.md` si une FR existante est étendue.

**Gate 1** : contrats relus, data model validé, aucune migration destructive.

### Phase 2 — Fondations

- Flags `paiement_direct`, `caution_empreinte`, `import_annonce`, `pricing_v2`, `inbox_ota`, `guide_v2`, `avis_ota`, `widget_v2`, `mobile_push`, `conformite`.
- Migrations additives : `saisons`, `regles_prix`, `messages_canal`, `avis_externes`, `demandes_avis`, `widget_configs`, `push_subscriptions`, `conformite_logements`, colonnes `mode_reservation`, `gap_night`, `source_import`.
- Helpers : `qr-code.ts`, `web-push.ts`, `message-canal-port.ts`.
- Tests de contrat Stripe/WhatsApp/OTA (mock + sandbox).

**Gate 2** : migrations vertes, flags documentés, tests de contrat passent ou sont marqués EXTERNE.

### Phase 3 — US1 + US2 : argent (MVP)

- Brancher `ReserverDirect` dans `/reserver` (mode instantané), garder `DemanderReservationDirecte` pour la demande.
- Brancher `PayerEcheance` dans `/reserver/[ref]/checkout` et le webhook.
- Étendre `verifierEtLireWebhook` à `payment_intent.*`.
- Exposer `GererCaution` dans `/hote/cautions`.
- Ajouter remboursement et relances d'impayés.
- E2E sans insertion SQL.

**Gate 3** : un acompte, un solde, une caution et un remboursement passent en Stripe test ; zéro double débit.

### Phase 4 — US3 : onboarding

- Import assisté d'annonce, préremplissage, validation humaine.
- Assistant 5 étapes, guide/messages/iCal proposés.
- Réservation test et chrono.
- Preuve : parcours < 30 min.

### Phase 5 — US4 : pricing

- Saisons nommées, règles par canal, last-minute, gap night, prix semaine.
- Calcul unique côté domaine, utilisé par site, devis et push.
- Écran « pourquoi ce prix ».

### Phase 6 — US5 : inbox

- Webhook WhatsApp entrant, templates, médias, opt-out.
- `lireMessages`/`envoyerMessage` fournisseur si disponible.
- Fil unifié, badges, SLA, brouillon IA.
- Preuve : WhatsApp + OTA dans le même fil.

### Phase 7 — US6 + US7 : guide et avis

- QR, recommandations, lieux, commerces, contact, PDF, offline.
- Import d'avis OTA, agrégation, réponse, relance J+1/J+7.
- Preuve : QR scanné, avis importé, relance envoyée.

### Phase 8 — US8 + US9 : site et distribution

- Widget bouton/flottant, thème, documentation.
- Pages blog/FAQ/villes, domaine, certificat, comparateur.
- Preuve sandbox fournisseur : booking < 2 min, prix < 2 min, stop-sell, alerte.
- Prix par canal et mapping des plans.

### Phase 9 — US10 + US11 : mobile, académie, conformité

- PWA manifest, installation, push, offline.
- Enveloppe Capacitor ensuite, avec push natif et caméra, sans réécrire l'UI.
- 8 modules de formation, calculateur public, page conformité, tableau par logement.
- Décision native documentée, pas de code natif sans gate.

### Phase 10 — Finitions

- Traductions 6 langues, accessibilité, budgets JS, docs, changelog, `etat-reel`.
- Nettoyage des flags temporaires, retrait des anciens chemins si nécessaire.

## Risks and Mitigations

| Risque | Impact | Mitigation |
|---|---|---|
| Double débit / double capture | Critique | Idempotence par `evt_` + `ref`, test de rejeu, audit |
| Empreinte expirée | Moyen | Alerte J-1, capture avant expiration, fallback caution virement |
| WhatsApp non conforme (opt-in, 24 h) | Élevé | Templates approuvés, refus explicite, journal |
| OTA messaging absent | Moyen | Marquer EXTERNE, ne pas promettre, garder email |
| Import Airbnb interdit | Élevé | Navigateur une annonce à la fois, validation humaine, pas de crawl ni de session OTA stockée |
| Chevauchement de saisons | Moyen | Priorité explicite + test de conflit |
| Gap night vs buffer ménage | Moyen | Le buffer prime, message clair |
| Saisons et plans tarifaires incohérents | Moyen | Calcul unique, tests de priorité |
| Domaine DNS | Faible | Vérification guidée, rollback |
| PWA iOS sans push | Faible | Message explicite, pas de promesse |
| Complexité des 11 histoires | Élevé | Vagues, gates, pas de big bang |

## Complexity Tracking

| Violation / complexité | Pourquoi nécessaire | Alternative rejetée |
|---|---|---|
| Trois fournisseurs externes (Stripe, Meta, OTA) | Paiement, WhatsApp et distribution ne peuvent pas être réécrits | Construire un PSP / un réseau OTA : hors périmètre |
| Webhook `payment_intent` en plus de `checkout.session` | La caution par empreinte exige les deux | Caution manuelle : ne répond pas au standard |
| Table `saisons` au-dessus des prix par date | Lisibilité et réutilisation | Multiplier les plages : illisible |
| Import assisté d'annonce | Time-to-value | Scraping : CGU et risque juridique |
| PWA + Capacitor | Coût maîtrisé, même code, push natif | App native immédiate : prématuré |

## Migration and Rollback

- Chaque migration est additive ; aucun `DROP` avant la fin de la vague.
- Chaque flag permet de couper la fonction sans redéploiement.
- Un lot qui échoue est retiré par son flag, pas par un rollback de base.
- Les tables neuves restent vides si le flag est off ; aucun impact sur les écrans existants.

## Documentation to Update

- `v2/README.md` (paiement, caution, WhatsApp, guide, widget)
- `docs/registres/etat-reel.md` (à la fin de chaque vague)
- `docs/registres/changelog.md`
- `specs/002-parite-lodgify/matrice-fr.md` (FR étendues)
- `docs/analyses/alternatives-2026-12/` (statut des écarts)
- `docs/plans/PLAN-COMBLEMENT-DIVERGENCES-2026-12.md` (avancement)
