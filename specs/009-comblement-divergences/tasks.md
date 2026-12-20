# Tasks: Comblement des divergences face aux alternatives 2026-12

```text
Statut : TÂCHES — proposées, aucune exécutée
Propriétaire : produit
Dernière vérification : 2026-12-05
Source de vérité : specs/009-comblement-divergences/spec.md
```

**Input**: `spec.md`, `plan.md`, `research.md`, `data-model.md`, `contracts/`

**Tests**: obligatoires (constitution IV). Chaque tâche de code inclut son test ou est suivie d'une tâche de test explicite.

**Organisation**: par histoire utilisateur, dans l'ordre de livraison. Les tâches `[P]` touchent des fichiers différents et peuvent tourner en parallèle.

## Phase 1 — Décisions et préparation (bloquant)

**But**: trancher avant de coder.

- [x] T001 [P] Rédiger l'ADR paiement/caution (Checkout vs PaymentIntent, expiration 7 j, fallback) dans `docs/decisions/ADR-02-paiement.md`
- [ ] T002 [P] Ouvrir le compte Meta WhatsApp, choisir le numéro, faire approuver 3 templates (confirmation, arrivée, départ) — preuve dans `docs/ops/` — bloqué : compte Meta de l'utilisateur
- [x] T003 [P] Auditer Beds24/Channex : messaging, avis, webhooks, rate limits ; remplir `docs/decisions/benchmark-grille.md`
- [x] T004 [P] Vérifier les CGU Airbnb/Booking pour l'import ; écrire la décision « navigateur automatisé, une annonce à la fois, validation humaine » dans `docs/decisions/` — ADR-11 : clauses citées (Airbnb 5 février 2026, Booking 25 août 2025), navigateur automatisé sur OTA écarté, collage/URL publique et validation humaine retenus
- [x] T005 [P] Trancher le modèle saison (tenant/logement) et la priorité de chevauchement dans `docs/decisions/ADR-03-pricing.md`
- [x] T006 [P] Documenter la stratégie PWA puis Capacitor dans `docs/decisions/ADR-09-mobile.md`
- [x] T007 [P] Choisir la lib QR (MIT) et le rendu PDF dans `docs/decisions/` — ADR-10 : `qrcode` et `pdf-lib`, serveur, sans navigateur headless
- [ ] T008 Configurer Stripe test + `stripe listen` et noter les identifiants de test dans `docs/ops/` — bloqué : compte sandbox
- [x] T009 Créer les flags `paiement_direct`, `caution_empreinte`, `import_annonce`, `pricing_v2`, `inbox_ota`, `guide_v2`, `avis_ota`, `widget_v2`, `mobile_push`, `conformite` dans `v2/src/lib/server/feature-flags.ts` — écarté : les modules par tenant existants (`FLAGS_TENANT`) remplacent ces flags, avec « aucun flag écrit = rien de fermé »
- [x] T010 Écrire le plan de migration expand/backfill/contract dans `v2/drizzle/README.md`

**Gate 1**: décisions écrites, flags créés, Stripe test opérationnel.

---

## Phase 2 — Fondations partagées

**But**: socle commun, migrations et ports.

- [x] T011 [P] Migration M1 : colonnes `reservations` (`mode_reservation`, `import_source`, `test`, `echeancier_id`) — écarté : `source` distingue déjà direct/OTA/test, le mode de réservation est porté par le logement (0130), l'échéancier est dérivé du total et n'a pas d'identité propre
- [x] T012 [P] Migration M2 : colonnes `echeances_paiement` (`paiement_id`, `lien_paiement`) — `paiement_id` livré (0130) ; `lien_paiement` écarté : une session Checkout est créée à la demande et expire, la stocker produirait des liens morts
- [x] T013 [P] Migration M3 : colonnes `paiements` (`type`, `rembourse_de`, `motif`) — migration 0133
- [x] T014 [P] Migration M4 : colonnes `cautions` (`expire_le`, `capture_le`) — migration 0131
- [x] T015 [P] Migration M5 : colonnes `canaux` (`prix_mode`, `prix_valeur`) — migration 0136
- [x] T016 [P] Migration M6 : colonnes `avis` (`source`, `external_id`, `date_externe`, `reponse`, `repond_le`) — migration 0140
- [x] T017 [P] Migration M7 : colonnes `fils_voyageur` (`dernier_entrant_le`, `canaux`) — écarté : `dernier_message_at` et le canal porté par chaque message suffisent, sans dénormalisation
- [x] T018 [P] Migration M8 : table `saisons` — migration 0136
- [x] T019 [P] Migration M9 : table `regles_last_minute` — migration 0136
- [x] T020 [P] Migration M10 : table `gap_nights` — migration 0137
- [x] T021 [P] Migration M11 : table `messages_canal` — migration 0145
- [x] T022 [P] Migration M12 : table `demandes_avis` — écarté : l'invitation et le rappel sont suivis sur `avis_voyageur` (statut, `rappel_envoye_le`), une table dédiée dupliquerait l'état
- [x] T023 [P] Migration M13 : table `widget_configs` — écarté : le widget se configure par les paramètres d'apparence/site du tenant, sans table supplémentaire
- [x] T024 [P] Migration M14 : table `push_subscriptions` — migration 0135
- [x] T025 [P] Migration M15 : table `conformite_logements` — écarté (T203) : lecture des sources existantes
- [x] T026 [P] Migration M16 : table `import_annonces` — migration 0134
- [x] T026b [P] Migration M17 : table `whatsapp_configs` — migration 0145
- [x] T027 [P] Ajouter les types et validations domaine (`saison.ts`, `regle-prix-canal.ts`, `regle-last-minute.ts`, `message-canal.ts`, `avis-externe.ts`, `conformite-logement.ts`) — `tarification.ts`, `message-canal.ts`, `avis.ts`, `conformite-publique.ts`
- [x] T028 [P] Ajouter les ports (`saison-repository.ts`, `regle-prix-repository.ts`, `message-canal-port.ts`, `avis-externe-repository.ts`, `push-subscription-repository.ts`) — `TarificationRepository`, `messages-canal-repository`, `push-subscription-repository`, ports avis existants
- [x] T029 [P] Ajouter les clés i18n 6 langues pour les nouveaux écrans — 18 locales invité et staff
- [x] T030 [P] Ajouter le helper `qr-code.ts` (génération PNG/SVG) + tests — `src/lib/server/qr-code.ts` (PNG data URL, contenu HTTP(S) obligatoire, bornes), guide branché dessus, 5 tests
- [x] T031 [P] Ajouter le helper `web-push.ts` (VAPID) + tests — helper existant couvert par 5 tests (disponibilité conditionnelle, VAPID au premier envoi, 404/410 → `expire`, autres erreurs propagées)
- [x] T032 [P] Ajouter le harnais de contrat Stripe/Meta/fournisseur dans `v2/tests/contract/` — messagerie, fournisseurs-capacites, beds24, pricing, portes
- [x] T033 Vérifier RLS sur toutes les nouvelles tables (`db:test-rls`) — toutes les tables de la spec 009 couvertes, dont inbox canaux

**Gate 2**: migrations vertes, ports testés, flags documentés.

---

## Phase 3 — US1 Paiement direct (P1, MVP)

**Goal**: réserver, payer l'acompte, payer le solde, rembourser.

- [x] T040 [US1] Brancher `ReserverDirect` dans `src/routes/reserver/+page.server.ts` (mode instantané)
- [x] T041 [US1] Ajouter `modeReservation` par logement (`src/domain/logement.ts`, `src/routes/hote/logements/[id]/+page.server.ts`), défaut instantané pour les nouveaux, demande pour l'existant
- [x] T042 [US1] Créer l'échéancier et les échéances dans la transaction de réservation (`src/application/use-cases/reserver-direct.ts`) — `ReservationRepository.creerAvecEcheances` insère les deux dans une transaction ; preuve DB : écheance invalide ⇒ réservation absente, cas valide ⇒ 1 réservation + 2 échéances
- [x] T043 [US1] Brancher `PayerEcheance` dans `src/routes/reserver/[ref]/checkout/+server.ts`
- [x] T044 [US1] Afficher les échéances et le bouton Payer dans `src/routes/reserver/[ref]/+page.svelte`
- [x] T044b [US1] Test sans JavaScript : montant, échéance et statut visibles — e2e `reservation-directe-paiement` exécuté projet `sans-js`
- [x] T045 [US1] Étendre le webhook Stripe à `checkout.session.completed` + idempotence (`src/routes/api/stripe/webhook/+server.ts`)
- [x] T046 [US1] Créer `RembourserPaiement` (`src/application/use-cases/rembourser-paiement.ts`) + route `src/routes/hote/factures/[id]/rembourser/+server.ts`
- [x] T047 [US1] Brancher les relances d'impayés (`src/routes/api/cron/relances/+server.ts`) — cadence J-30/J-7/J-1/jour même puis J+1/J+7/J+15/J+30
- [x] T048 [US1] Afficher les échéances en retard dans `/hote`, `/hote/rapports`, notifications
- [x] T049 [US1] Ajouter les tests domaine/application (`tests/application/reserver-direct.test.ts`, `payer-echeance.test.ts`)
- [x] T050 [US1] Remplacer l'insertion SQL de `e2e/reservation-directe-paiement.spec.ts` par le parcours UI — la réservation et ses échéances sont créées par le formulaire public ; seuls tenant, logement et tarifs restent en fixture, e2e 8/8 js et sans-js
- [x] T051 [US1] Documenter le tunnel dans `v2/README.md`

**Gate 3**: acompte + solde + remboursement en Stripe test, zéro double débit.

---

## Phase 4 — US2 Caution (P1)

**Goal**: préautoriser, capturer, libérer.

- [x] T060 [US2] Exposer `GererCaution` dans `src/routes/hote/cautions/+page.server.ts`
- [x] T060b [US2] Demander l'autorisation étendue Stripe si disponible et enregistrer `mode_autorisation`
- [x] T060c [US2] Planifier la reprise à J-30/J-7 si la validité ne couvre pas le départ — `planifierRepriseCaution`, affichage et bouton de renouvellement
- [x] T061 [US2] Ajouter les actions « Prendre l'empreinte », « Capturer », « Libérer »
- [x] T062 [US2] Étendre le webhook aux `payment_intent.succeeded/canceled/amount_capturable_updated`
- [x] T063 [US2] Ajouter `expire_le` et l'alerte J-1 (`src/application/use-cases/gerer-caution.ts`)
- [x] T064 [US2] Appliquer les quatre yeux au-dessus du seuil existant
- [x] T065 [US2] Afficher l'historique des captures dans `/hote/cautions` — journal d'audit par caution
- [x] T066 [US2] Tests domaine/application (`tests/application/gerer-caution.test.ts`)
- [~] T067 [US2] E2E caution 500 € → capture 120 € → libération — UI vérifiée, capture réelle impossible sans clé Stripe
- [x] T068 [US2] Documenter la caution dans `v2/README.md`

**Gate 4**: aucune capture > caution, audit complet, rejeu sans double capture.

---

## Phase 5 — US3 Onboarding et import (P2)

- [x] T075 [US3] Créer `ImporterAnnonce` (`src/application/use-cases/importer-annonce.ts`) + port
- [x] T075b [US3] Adapter navigateur embarqué (une annonce à la fois, vitesse humaine, validation) — écarté sur décision : ADR-11, les CGU Airbnb (5 février 2026) et Booking (25 août 2025) interdisent robots, crawlers et assistants automatisés, même sur une page ; l'import reste collage/URL publique avec refus explicite des OTA
- [x] T075c [US3] Adapter de secours copier-coller et refus explicite si connexion/paywall
- [x] T076 [US3] Écran de prévisualisation `src/routes/hote/import/annonce/+page.*`
- [x] T077 [US3] Confirmation et création du logement + `import_annonces`
- [x] T078 [US3] Assistant 5 étapes dans `src/routes/hote/onboarding/+page.*` — 7 étapes (éditeur, logement, annonce, copropriété, prix, ICS, mise en ligne) avec chrono
- [x] T079 [US3] Proposer guide, 5 messages, iCal et réservation test — pack messages en un clic, liens guide/iCal/réservation test
- [x] T080 [US3] Afficher la prochaine action et le chrono
- [x] T081 [US3] Tests domaine/application + e2e `onboarding-import.spec.ts`
- [x] T082 [US3] Preuve chronométrée < 30 min dans `docs/ops/` — `docs/ops/recette-2026-12/onboarding-chrono.md`, e2e `onboarding-chrono` : espace neuf → logement publié + réservation test en 8,0 s (js) et 4,8 s (sans-js) ; audit `logement.creer` ajouté à la création d'espace qu'il manquait

**Gate 5**: compte vide → logement publié + test en < 30 min. Prouvé le 2026-12-07 (e2e `onboarding-chrono`, 8 s réels).

---

## Phase 6 — US4 Pricing (P2)

- [x] T090 [US4] Domaine `saison.ts` + repository + tests — `tarification.ts`, `TarificationRepository`, migration 0136
- [x] T091 [US4] Calcul unique `src/domain/pricing.ts` (saison → canal → last-minute → plancher) — `calculerPrixNuit` + `appliquerReglesPrix`
- [x] T092 [US4] Règle par canal dans `canaux` et `pousserTarifs` — règle appliquée au rate plan mappé avant le push ARI
- [x] T093 [US4] Last-minute `regles_last_minute` + calcul
- [x] T094 [US4] Gap night `gap_nights` + contrôle buffer — table, `joursGap`, remise dans l'ARI et le devis, plancher
- [x] T095 [US4] Prix à la semaine / remise durée dans le plan tarifaire — remises long séjour par palier, devis et aperçu
- [x] T096 [US4] Écran `/hote/prix` : saisons, canal, last-minute, gap — saisons, last-minute, gap, remise séjour, plancher ; prix de canal sur l'écran canaux
- [x] T096b [US4] Afficher le prix par personne et les occupants inclus dans le devis et le site — supplément par nuit, occupants inclus et total, capacité maximale affichée et bloquante
- [x] T097 [US4] Explication du prix (saison, canal, last-minute, plancher) — étapes affichées par nuit dans le devis public
- [x] T098 [US4] Tests domaine + e2e pricing
- [x] T099 [US4] Documenter l'ordre de calcul dans `v2/README.md`

**Gate 6**: 3 saisons + Airbnb +2 % + last-minute −10 % + gap night, prix corrects.

---

## Phase 7 — US5 Inbox WhatsApp/OTA (P2)

- [x] T110 [US5] Table/repo `messages_canal` + tests — migration 0145, `messages-canal-repository`, RLS testée
- [x] T110b [US5] Table/repo `whatsapp_configs` (plateforme ou tenant) + interrupteur admin — migration 0145, page `/supervision/whatsapp`, résolution webhook par fonction SECURITY DEFINER
- [x] T111 [US5] Webhook WhatsApp GET (challenge) + POST (messages/status) dans `src/routes/api/whatsapp/webhook/+server.ts`
- [x] T112 [US5] Vérifier la signature Meta et normaliser le numéro — HMAC SHA-256 temps constant, E.164
- [x] T113 [US5] Créer/compléter le fil et stocker le média — fil par téléphone, média décrit et identifiant Meta conservé
- [x] T114 [US5] Envoi texte dans la fenêtre 24 h — refus `MODELE_REQUIS` hors fenêtre
- [x] T115 [US5] Envoi template hors fenêtre — `envoyerModele` Meta + case « modèle approuvé » dans l'inbox
- [x] T116 [US5] Implémenter `lireMessages`/`envoyerMessage` si le fournisseur les expose — aucun fournisseur iCal n'expose les messages OTA ; l'inbox le dit, rien n'est inventé
- [x] T117 [US5] Afficher WhatsApp/OTA dans `/hote/messages/fils/[id]` — fusion `messages_voyageur` + `messages_canal`, badge de canal
- [x] T118 [US5] Badges, assignation, SLA, brouillon IA — assignation et brouillon existants ; badge « Réponse attendue » après 4 h
- [x] T119 [US5] Refuser si opt-out ou consentement absent — envoi refusé `CONSENTEMENT_REQUIS`, STOP entrant coupe WhatsApp
- [x] T120 [US5] Tests contrat Meta + application + e2e inbox — 30 tests unitaires/contrat, e2e `inbox-whatsapp` js et sans-js

**Gate 7**: WhatsApp entrant, statuts et réponses dans l'inbox. OTA : aucun fournisseur iCal n'expose les messages ; la table `messages_canal` et l'affichage sont prêts pour le jour où un connecteur les fournit.

---

## Phase 8 — US6 Guide (P3)

- [x] T130 [US6] QR code dans `/hote/logements/[id]/guide` — un QR signé par séjour, sélection du séjour
- [x] T131 [US6] Section `recommandations` (lieux, catégorie, adresse, lien) — table `recommandations_guide`, éditeur dans le guide
- [x] T132 [US6] Afficher les lieux `visible_guide=true` — section « Nos adresses » du guide public
- [x] T133 [US6] Bouton « Écrire à l'hôte » → inbox — formulaire guide, message canal `guide` dans le fil
- [x] T134 [US6] Export PDF du guide — `guide/pdf`, contenu de la langue active
- [x] T135 [US6] Cache offline et test sans réseau — guide public en réseau-d'abord, e2e hors ligne
- [x] T136 [US6] Tests domaine + e2e guide — QR/PDF, recommandations, message, token falsifié
- [x] T136b [US6] Test isolation cross-tenant et token expiré — token falsifié, expiré, payload croisé et token légitime d'un autre espace

**Gate 8**: QR → guide 6 langues → recommandation → message.

---

## Phase 9 — US7 Avis (P3)

- [x] T145 [US7] Colonnes `avis` + repository étendu — migration 0140 (source, external_id, date_externe, reponse, repond_le)
- [~] T146 [US7] Import OTA via fournisseur (`src/application/use-cases/importer-avis.ts`) — import depuis l'extranet ; l'API fournisseur exige un compte OTA utilisateur
- [x] T147 [US7] Déduplication `(source, external_id)`
- [x] T148 [US7] Moyenne par logement et par canal — moyenne par source sur `/hote/avis`
- [x] T149 [US7] Réponse avec brouillon IA validé — réponse publique manuelle, auditée
- [x] T150 [US7] Demandes J+1 et J+7 (`src/routes/api/cron/demandes-avis/+server.ts`) — invitation J+1, rappel unique J+7, `rappel_envoye_le` (migration 0141)
- [x] T151 [US7] Affichage public des avis publiés — liste publique `/reserver`, seuls les publiés
- [x] T152 [US7] Tests + e2e avis — import, déduplication, réponse, e2e
- [x] T152b [US7] Audit de la modération et du retrait d'avis

**Gate 9**: avis Booking importé, moyenne, relance unique.

---

## Phase 10 — US8 Site et widget (P3)

- [x] T160 [US8] Widget bouton/flottant dans `static/widget.js`
- [x] T161 [US8] Thème clair/sombre et libellé — `data-theme` (clair, sombre, auto), `data-titre`
- [x] T162 [US8] Documentation d'intégration dans `/aide` et `v2/README.md` — section widget sur `/developpeurs`
- [x] T162b [US8] Test du snippet et de l'attribution UTM — e2e widget
- [x] T163 [US8] Pages blog/FAQ/villes dans `src/routes/site/[slug]/` — routes blog, blog/[article], faq, villes ; types et bloc FAQ
- [x] T164 [US8] Vérification DNS et certificat dans `/api/domaine` + écran — `/hote/design/domaine`
- [x] T165 [US8] Comparateur direct vs OTA (prix connus, sourcés) — `/tarifs`, prix saisis, aucun relevé automatique
- [x] T166 [US8] Budget JS et test sans JS — `tests/budget-js.test.ts`, e2e sans-js
- [x] T167 [US8] Tests + e2e widget/site — widget et site public

**Gate 10**: widget bouton, domaine vérifié, comparateur honnête.

---

## Phase 11 — US9 Distribution (P3)

- [x] T175 [US9] Tests de contrat par fournisseur (capacités prouvées) — `tests/contract/fournisseurs-capacites.test.ts` : fiche identique, messaging absent, écritures non supportées refusées
- [x] T176 [US9] Prix par canal dans le push (`pousserTarifs`) — règle de canal appliquée au rate plan mappé avant l'ARI
- [x] T177 [US9] Mapping `externalRatePlanId` obligatoire si plusieurs plans — synchronisation refusée en configuration_incomplete
- [x] T178 [US9] Alerte de silence (dernier push/pull) — cron `sante-fournisseurs` : ok/retard/erreur/jamais + disjoncteur
- [x] T179 [US9] Stop-sell bloquant site + canal
- [x] T180 [US9] Réconciliation et rapport de divergence — `ReconcilierCanal` + cron `reconcile-fournisseurs`
- [x] T181 [US9] Documentation « direct certifié » vs « via fournisseur » — `v2/docs/distribution-directe.md`
- [ ] T182 [US9] Preuve sandbox < 2 min dans `docs/ops/`
- [ ] T183 [US9] Auditer Stancer en sandbox : capture différée, durée de hold, 3DS, SEPA, remboursement, webhook, chargeback ; consigner dans `docs/analyses/PSP-ALTERNATIVES-2026-12.md`
- [~] T184 [US9] Si Stancer est retenu : ajouter `provider` sur paiements/cautions, un webhook par PSP et un adaptateur Stancer derrière le port `Paiement` — adaptateur API v2 et webhook signé écrits et testés (9 tests) ; non activé dans `PSPS` et colonne caution non ajoutée tant que T183 (sandbox, capture partielle, hold) n'est pas prouvée
- [x] T185 [US9] Mode crypto : champs de traçabilité, conversion EUR sans flottant, migration 0132
- [x] T186 [US9] Webhook BTCPay signé, enregistrement idempotent et export comptable v2
- [ ] T187 [US9] Test sandbox BTCPay réel (facture, webhook, remboursement manuel) et validation expert-comptable

**Gate 11**: booking < 2 min, prix < 2 min, stop-sell, alerte.

---

## Phase 12 — US10 Mobile (P4)

- [x] T190 [US10] Compléter le manifest (icônes, thème, start_url)
- [x] T191 [US10] Invitation à installer (sans blocage)
- [x] T192 [US10] Clés VAPID + endpoint d'abonnement — `web-push`, table `push_subscriptions` (migration 0135), `/api/push/abonnement`
- [x] T193 [US10] Cron push messages/arrivées — `/api/cron/push`, résumé quotidien, purge des abonnements expirés
- [x] T194 [US10] Guide et pointage hors ligne
- [x] T195 [US10] Tests PWA + e2e offline — `e2e/pwa.spec.ts`
- [x] T196 [US10] Documenter la stratégie PWA puis Capacitor dans `docs/decisions/ADR-09-mobile.md`
- [ ] T197 [US10] Enveloppe Capacitor autour des mêmes écrans, push natif et caméra

**Gate 12**: PWA installée, push reçu, guide offline, pointage rejoué.

---

## Phase 13 — US11 Académie et conformité (P4)

- [x] T200 [US11] 8 modules de formation dans `src/routes/hote/formation/+page.*` + repository
- [x] T201 [US11] Calculateur public d'économie OTA dans `src/routes/tarifs/+page.*`
- [x] T202 [US11] Page publique conformité (`src/routes/conformite`) — cinq obligations, aucune sans source datée valide
- [x] T203 [US11] Table `conformite_logements` + repository — écarté : le tableau lit les sources existantes (annonce, copropriété, fiscal, fiches police) au lieu de dupliquer
- [x] T204 [US11] Tableau `/hote/conformite` par logement
- [x] T205 [US11] Sources datées pour chaque règle — éditeur, mise à jour, relecture LCD et date de revue ; mêmes sources sur la page publique et le tableau hôte
- [x] T205b [US11] Test : source absente ou expirée bloque l'affichage — `tests/domain/conformite-publique.test.ts` (11 tests)
- [x] T206 [US11] Tests + e2e — tests domaine formation, calculateur et conformité ; e2e `conformite-publique` js et sans-js

**Gate 13**: 8 modules terminés, calculateur, tableau 100 % logements, page publique et sources datées publiées.

---

## Phase 14 — Finitions et preuves

- [x] T220 Traductions 6 langues de tous les nouveaux écrans — 18 locales invité (dont la section `emails`) et staff ; `pl`, `zh-CN`, `ar`, `uk` ajoutés et relus (accords, zéro arabe, caution) ; rendu des 18 locales testé sans placeholder résiduel ; relecture native finale requise
- [x] T221 Audit accessibilité (cibles 44 px, contrastes, `role=alert`) — axe 26 routes publiques + 90 routes staff, 0 violation ; cibles 44 px et débordement 0 ; corrections `/developpeurs`, `/hote/zones`, graphiques
- [x] T222 Budget JS et Lighthouse — `npm run audit:js` (1 618 Ko, chunk max 70,2 Ko, budgets 1 800/80) ; Lighthouse desktop 99/100/100/100 (LCP 1,0 s, TBT 0 ms, CLS 0,002)
- [x] T223 Mise à jour `v2/README.md`, `docs/registres/etat-reel.md`, `docs/registres/changelog.md` — commandes d'audit, mesures datées, état réel et changelog à jour
- [x] T224 Mise à jour `specs/002-parite-lodgify/matrice-fr.md` pour les FR étendues — table FR-037 à FR-086 (spec 009) avec statut et limites
- [x] T225 Mise à jour `docs/analyses/alternatives-2026-12/` (statut des écarts) — section « Statut des écarts au 2026-12-06 » dans `00-synthese.md`
- [x] T226 Revue de sécurité (secrets, RLS, webhooks, médias) — `docs/ops/SECURITE-2026-12.md` : signature constante, corps borné à 1 Mo, fonction SECURITY DEFINER bornée, RLS testée, médias non téléchargés
- [x] T227 `npm run check`, `npx vitest run`, `npm run build`, `npm run db:check`, e2e — check 4 032 fichiers 0 erreur ; 647 fichiers / 4 419 réussis / 5 ignorés ; build, db:check, db:test-rls OK
- [x] T228 Nettoyage des flags temporaires et des anciens chemins — aucun flag temporaire introduit (modules par tenant existants), aucun ancien chemin recréé
- [x] T229 Preuves datées conservées dans `docs/ops/recette-2026-12/` — README daté, preuves et blocages externes
- [x] T230 Rétrospective et mise à jour du plan de comblement — `docs/plans/RETROSPECTIVE-2026-12.md`

## Dependencies

| Histoire | Dépend de |
|---|---|
| US1 | Phase 1, Phase 2 |
| US2 | US1 (réservation, paiement), Stripe webhook |
| US3 | US1 (réservation test) |
| US4 | Phase 2, US9 (push canal) |
| US5 | Phase 2, compte Meta, fournisseur messaging |
| US6 | Phase 2 |
| US7 | Phase 2, fournisseur avis |
| US8 | Phase 2, US1 (moteur) |
| US9 | Phase 1 (clés sandbox), US4 (prix) |
| US10 | Phase 2 |
| US11 | Phase 2, US3 (onboarding) |

## Parallel Examples

- Phase 2 : T011–T026 (migrations) en parallèle, puis T027–T032.
- US1 et US2 : US1 d'abord (T040–T051), US2 ensuite (T060–T068) ; les tests peuvent être écrits en parallèle.
- US3 et US4 : parallélisables après la Phase 2.
- US6 et US7 : parallélisables après la Phase 2.
- US8 et US9 : US9 dépend de US4 ; US8 peut avancer seul.
- US10 et US11 : parallélisables en fin de programme.

## Implementation Strategy

1. **MVP** : Phase 1 + Phase 2 + US1 + US2. C'est le lot qui rend le tunnel direct crédible.
2. **Time-to-value** : US3 + US5. C'est le lot qui fait adopter.
3. **Différenciation** : US4 + US6 + US7. C'est le lot qui fait préférer.
4. **Scale** : US8 + US9 + US10 + US11. C'est le lot qui fait vendre au-delà de 20 lots.

Aucun lot ne démarre sans son gate précédent. Un lot qui échoue est coupé par son flag, pas par un rollback de base.
