# Feature Specification: Comblement des divergences face aux alternatives 2026-12

```text
Statut : DRAFT — spec proposée
Propriétaire : produit
Dernière vérification : 2026-12-05
Source de vérité : docs/analyses/alternatives-2026-12/ + docs/plans/PLAN-COMBLEMENT-DIVERGENCES-2026-12.md
Remplace / remplacé par : —
```

**Feature Branch**: `009-comblement-divergences`

**Created**: 2026-12-05

**Status**: Draft

**Input**: « Fait un plan SpecKit de tout » — combler tout ce que les alternatives (Driing, Tot-Ora, GreenGo, Localoge, Lodgify, Boostly, Amenitiz) font et que LCD ne fait pas, ou fait partiellement.

## 0. Contexte et principe

L'analyse `docs/analyses/alternatives-2026-12/` a comparé LCD V2 à huit services. Elle distingue trois familles : places de marché (GreenGo, Localoge, Driing), logiciels (Tot-Ora, Lodgify, Amenitiz) et agence (Boostly). La présente spec ne demande pas de cloner ces produits : elle demande de **combler les écarts utiles à la conciergerie LCD**, en finissant ce qui est déjà codé et en créant ce qui manque.

Deux règles gouvernent la spec :

1. **Un écart n'est réglé que si la chaîne utilisateur est complète**, pas si le domaine ou le port existe. Le plan de comblement a montré que `ReserverDirect`, `PayerEcheance` et `GererCaution` existent sans route appelante.
2. **Ce qui dépend d'un tiers (OTA, Meta, Stripe, PDP) est marqué EXTERNE** : on prépare, on prouve en sandbox, on ne promet pas.

## 1. Inventaire des divergences

| # | Divergence | Statut actuel | Histoire |
|---|---|---|---|
| 1 | Paiement direct : échéancier, acompte, solde, remboursement | PARTIEL critique | US1 |
| 2 | Caution par empreinte Stripe | PARTIEL critique | US2 |
| 3 | Import d'annonce existante + onboarding 30 min | ABSENT/PARTIEL | US3 |
| 4 | Pricing : saisons, canal, last-minute, gap night, semaine | PARTIEL | US4 |
| 5 | Inbox OTA + WhatsApp entrant | PARTIEL/EXTERNE | US5 |
| 6 | Guide voyageur : QR, recommandations, commerces, contact | PARTIEL | US6 |
| 7 | Avis OTA, agrégation, relance, réponse | PARTIEL | US7 |
| 8 | Site direct : widget bouton, pages, domaine, comparateur | PARTIEL | US8 |
| 9 | Distribution certifiée : preuve sandbox, prix par canal, alertes | PARTIEL/EXTERNE | US9 |
| 10 | Mobile : PWA installable + push, natif optionnel | PARTIEL | US10 |
| 11 | Académie, promesse chiffrée, conformité | PARTIEL | US11 |

Le détail ligne à ligne est dans `docs/analyses/alternatives-2026-12/features.csv` (167 lignes). La spec ne répète pas chaque ligne : elle fixe le comportement attendu et les critères de recette.

## 2. User Scenarios & Testing

### US1 — Encaisser une réservation directe de bout en bout (P1)

Un voyageur réserve sur le site public, paie un acompte, règle le solde à l'échéance, et peut être remboursé. L'hôte voit chaque échéance et chaque paiement.

**Why this priority**: sans encaissement complet, le site direct n'est qu'un formulaire de demande ; c'est la promesse centrale face à Lodgify, Tot-Ora et Amenitiz.

**Independent Test**: créer une réservation sur `/reserver`, payer l'acompte via Stripe test, rejouer le webhook, payer le solde, rembourser partiellement. Aucune insertion SQL manuelle.

**Acceptance Scenarios**:

1. **Given** un logement publié avec tarifs et taxe, **When** un voyageur valide ses dates, **Then** une réservation est créée avec un échéancier acompte/solde et les échéances correspondantes.
2. **Given** une réservation avec un acompte dû, **When** le voyageur paie via Stripe Checkout, **Then** l'échéance passe à « payée », le paiement est tracé et le webhook rejoué ne crée pas de doublon.
3. **Given** une réservation annulée avec un paiement, **When** l'hôte rembourse, **Then** le remboursement est tracé, l'échéance est annulée et le solde est recalculé.
4. **Given** une réservation en mode « sur demande », **When** l'hôte accepte, **Then** l'échéancier est créé à l'acceptation, pas avant.

---

### US2 — Gérer la caution par empreinte (P1)

L'hôte demande une caution ; la carte du voyageur est préautorisée sans débit ; l'hôte capture tout ou partie après l'état des lieux, ou libère.

**Why this priority**: Lodgify, Tot-Ora et Amenitiz en font un standard ; LCD a le domaine et l'adapter, mais aucune route.

**Independent Test**: préautoriser 500 €, capturer 120 €, libérer le reste ; vérifier les statuts, l'audit et l'absence de double capture.

**Acceptance Scenarios**:

1. **Given** une réservation confirmée, **When** l'hôte prend l'empreinte, **Then** la caution passe à « reçue » avec un `empreinteId` et aucun débit.
2. **Given** une caution reçue, **When** l'hôte capture 120 €, **Then** la caution passe à « retenue » avec le montant, le motif et l'audit.
3. **Given** une caution reçue, **When** l'hôte libère, **Then** l'autorisation est annulée et la caution passe à « restituée ».
4. **Given** un webhook `payment_intent.succeeded`, **When** il correspond à une empreinte, **Then** la caution est marquée capturée sans double traitement.

---

### US3 — Importer une annonce et onboarder en 30 minutes (P2)

Un nouvel hôte part d'une annonce Airbnb (ou d'un site) et obtient un logement publié, un guide de base, des messages types, un canal iCal et une réservation test en moins de 30 minutes.

**Why this priority**: Tot-Ora importe un lien Airbnb en quelques secondes ; c'est le principal frein d'adoption face aux logiciels simples.

**Independent Test**: chronométrer un parcours complet depuis un compte vide jusqu'à une réservation test.

**Acceptance Scenarios**:

1. **Given** un compte vide, **When** l'hôte colle un lien d'annonce, **Then** LCD propose les champs récupérables (titre, description, photos, équipements) et laisse l'hôte valider ; une annonce à la fois, sans crawl ni contournement.
2. **Given** un logement créé, **When** l'hôte suit l'assistant, **Then** le guide, les 5 messages de séjour et le canal iCal sont proposés en un clic.
3. **Given** un logement prêt, **When** l'hôte lance la réservation test, **Then** le chrono d'onboarding affiche « terminé » avec la durée réelle.

---

### US4 — Piloter les prix par saison, canal, last-minute et gap night (P2)

L'hôte définit des saisons nommées, des règles par canal, du last-minute et accepte une nuit isolée. Le site direct et les canaux reçoivent les bons prix.

**Why this priority**: Tot-Ora et Amenitiz ont des saisons, des prix par canal et du last-minute ; LCD a des plages et 3 stratégies, mais pas ces règles.

**Independent Test**: un logement avec 3 saisons, Airbnb +2 %, last-minute -10 % à J-3 et gap night ; vérifier les prix sur le site et le canal.

**Acceptance Scenarios**:

1. **Given** trois saisons nommées, **When** l'hôte consulte le calendrier, **Then** chaque nuit affiche la saison et le prix applicable.
2. **Given** une règle « Airbnb +2 % », **When** le prix est poussé, **Then** le canal reçoit le prix majoré et le site direct le prix de base.
3. **Given** une règle last-minute, **When** la date entre dans la fenêtre, **Then** le prix baisse dans la limite du plancher.
4. **Given** une nuit isolée entre deux réservations, **When** l'hôte active le gap night, **Then** la nuit est vendable avec son prix dédié.

---

### US5 — Centraliser WhatsApp et les messages OTA dans l'inbox (P2)

Un message WhatsApp entrant, un message Booking et un email arrivent dans le même fil voyageur ; l'équipe répond depuis LCD, avec le bon canal et le bon consentement.

**Why this priority**: Lodgify et Amenitiz en font un pilier ; LCD a l'inbox email/SMS et un WhatsApp sortant limité.

**Independent Test**: envoyer un WhatsApp entrant, un message OTA simulé et un email ; vérifier un seul fil, les badges et la réponse.

**Acceptance Scenarios**:

1. **Given** un numéro WhatsApp opt-in, **When** le voyageur écrit, **Then** un fil est créé ou complété, avec le message, l'horodatage et le canal.
2. **Given** un message hors fenêtre 24 h, **When** l'hôte répond, **Then** LCD propose un modèle approuvé et refuse le texte libre.
3. **Given** un message OTA exposé par le fournisseur, **When** la synchronisation tourne, **Then** le message apparaît dans le fil et la réponse part par le fournisseur.
4. **Given** un opt-out WhatsApp, **When** l'hôte tente un envoi, **Then** l'envoi est refusé avec le motif.

---

### US6 — Enrichir le guide voyageur (P3)

Le voyageur scanne un QR code, ouvre le guide dans sa langue, voit les recommandations et les commerces locaux, et écrit à l'hôte.

**Why this priority**: Driing vend un livret avec QR, recommandations et contact ; LCD a 5 sections texte.

**Independent Test**: scanner le QR, changer de langue, ouvrir une recommandation, envoyer un message.

**Acceptance Scenarios**:

1. **Given** un logement publié, **When** l'hôte ouvre l'écran guide, **Then** un QR code et un lien signé sont disponibles.
2. **Given** un guide avec recommandations, **When** le voyageur l'ouvre hors ligne, **Then** les sections et les recommandations restent lisibles.
3. **Given** un voyageur dans le guide, **When** il clique « Écrire à l'hôte », **Then** un message part dans l'inbox avec le logement et la réservation.

---

### US7 — Importer et piloter les avis OTA (P3)

Les avis Booking/Airbnb sont importés, agrégés par logement et par canal, et l'hôte peut relancer un avis ou répondre.

**Why this priority**: la réputation est un actif ; LCD a des avis internes mais pas les avis OTA.

**Independent Test**: importer un avis Booking, vérifier la moyenne, envoyer une relance J+7.

**Acceptance Scenarios**:

1. **Given** un avis OTA disponible, **When** la synchronisation tourne, **Then** l'avis est créé avec sa source et son identifiant externe, sans doublon.
2. **Given** des avis sur deux canaux, **When** l'hôte ouvre `/hote/avis`, **Then** la moyenne par logement et par canal est affichée.
3. **Given** un séjour terminé sans avis, **When** J+7 arrive, **Then** une relance part (si consentement) et est tracée.

---

### US8 — Finaliser le site direct et le widget (P3)

L'hôte intègre un widget bouton sur son site, publie des pages locales, vérifie son domaine et affiche un comparateur de prix direct vs OTA.

**Why this priority**: Lodgify et Boostly vendent la conversion directe ; LCD a un widget iframe et un site correct, mais pas ces finitions.

**Independent Test**: intégrer le widget bouton, brancher un domaine, publier une page ville, afficher le comparateur.

**Acceptance Scenarios**:

1. **Given** un site existant, **When** l'hôte colle le script, **Then** un bouton ouvre le widget en iframe, avec un thème clair/sombre.
2. **Given** un domaine, **When** l'hôte lance la vérification, **Then** LCD affiche les enregistrements DNS et le certificat.
3. **Given** une annonce avec un prix OTA connu, **When** le comparateur s'affiche, **Then** l'écart est calculé et daté.

---

### US9 — Durcir la distribution certifiée (P3)

Un logement pilote reçoit une réservation OTA en moins de 2 minutes, pousse un prix en moins de 2 minutes, et un stop-sell bloque la vente. Les capacités de chaque fournisseur sont prouvées, pas déclarées.

**Why this priority**: c'est l'écart qui limite la vente au-delà de 10–20 lots ; il est déjà outillé mais pas prouvé.

**Independent Test**: sandbox Beds24 ou Channex, réservation, prix, stop-sell, alerte de santé.

**Acceptance Scenarios**:

1. **Given** un fournisseur actif, **When** une réservation sandbox est créée, **Then** elle apparaît dans LCD en < 2 min.
2. **Given** un changement de prix, **When** l'hôte l'enregistre, **Then** le canal le reçoit en < 2 min.
3. **Given** un stop-sell, **When** le voyageur tente de réserver, **Then** la nuit est refusée sur le site et le canal.
4. **Given** un canal silencieux depuis X heures, **When** le contrôle passe, **Then** une alerte est créée.

---

### US10 — Rendre le mobile utilisable (P4)

Le propriétaire installe la PWA, reçoit une notification et ouvre le guide hors ligne ; le prestataire pointe sans réseau.

**Why this priority**: GreenGo, Localoge, Amenitiz et Lodgify ont une app ; la PWA LCD existe mais n'est pas promue.

**Independent Test**: installer la PWA, recevoir un push, ouvrir le guide hors ligne, pointer sans réseau.

**Acceptance Scenarios**:

1. **Given** un navigateur compatible, **When** l'utilisateur ouvre LCD, **Then** une invitation à installer apparaît et le manifest est complet.
2. **Given** une PWA installée, **When** un message arrive, **Then** une notification push est reçue (si consentie).
3. **Given** une coupure réseau, **When** le prestataire pointe, **Then** le pointage est conservé et envoyé au retour.
4. **Given** l'enveloppe native Capacitor, **When** elle est installée, **Then** elle affiche les mêmes écrans, avec push natif et caméra, sans réécriture UI.

---

### US11 — Armer l'académie, la promesse et la conformité (P4)

L'hôte suit 8 modules courts, calcule son économie OTA, et voit pour chaque logement les obligations remplies ou manquantes.

**Why this priority**: Boostly vend une académie et une garantie ; Amenitiz vend la conformité ; LCD a les briques mais ne les raconte pas.

**Independent Test**: terminer 3 modules, utiliser le calculateur, ouvrir le tableau de conformité d'un logement.

**Acceptance Scenarios**:

1. **Given** un nouvel hôte, **When** il ouvre `/hote/formation`, **Then** 8 modules avec progression sont disponibles.
2. **Given** un nombre de logements et un taux d'OTA, **When** l'hôte utilise le calculateur, **Then** l'économie annuelle est estimée avec ses hypothèses.
3. **Given** un logement, **When** l'hôte ouvre le tableau de conformité, **Then** enregistrement, DPE, copropriété et taxe sont affichés avec leur statut.

---

### Edge Cases

- Webhook Stripe livré deux fois, ou événement `payment_intent` arrivant avant la création de la caution.
- Empreinte expirée avant la capture (délai bancaire) : la capture doit échouer proprement et proposer une alternative.
- Paiement partiel, remboursement partiel, trop-perçu.
- Réservation annulée après capture : remboursement ou avoir.
- Stripe non configuré : le tunnel doit afficher « paiement indisponible », pas une erreur 500.
- WhatsApp hors fenêtre 24 h, modèle non approuvé, numéro non opt-in, pièce jointe trop lourde.
- Message OTA non exposé par le fournisseur : l'inbox doit le dire, pas inventer.
- Import d'annonce sans photos ou sans adresse : l'hôte doit pouvoir compléter.
- Saison qui chevauche une plage de prix : la priorité doit être explicite et testée.
- Gap night qui crée un conflit de ménage : le buffer doit primer.
- Avis OTA en doublon ou modifié : l'identifiant externe doit dédupliquer.
- Domaine déjà utilisé, DNS non propagé, certificat en échec.
- PWA sur iOS : push non disponible, l'interface doit le dire.
- Deux langues pour un même guide : le repli doit être explicite.
- Conformité : logement sans numéro d'enregistrement dans une commune qui l'exige.

## 3. Requirements

### 3.1 US1 — Paiement direct

- **FR-001**: `/reserver` MUST create the reservation, tax, discount, payment schedule and installments in a single transaction when the listing is in instant mode. Each listing carries its own mode (`instant` or `demande`); new listings default to `instant`, existing listings stay `demande` until changed.
- **FR-002**: `/reserver` MUST keep the « sur demande » path and create the schedule only when the host accepts.
- **FR-003**: The checkout endpoint MUST create a Stripe session for the next due installment, not for an arbitrary amount.
- **FR-004**: The Stripe webhook MUST mark the installment paid exactly once, with idempotence by event id and payment ref.
- **FR-005**: A replay of the same webhook MUST NOT create a second payment, a second audit line or a second outbound webhook.
- **FR-006**: The host MUST be able to refund part or all of a payment, with a reason and an audit trail.
- **FR-007**: An overdue installment MUST appear in `/hote`, `/hote/rapports`, notifications and the relance cron.
- **FR-008**: The payment page MUST remain usable without JavaScript and MUST show amount, due date and status.
- **FR-009**: The system MUST refuse to create a payment if the reservation is cancelled, already paid, or outside the tenant.
- **FR-010**: The e2e test MUST create the reservation through the UI, not by inserting installments in SQL.

### 3.2 US2 — Caution par empreinte

- **FR-011**: The host MUST be able to take a card pre-authorization for a reservation, with amount and client email. The authorization MUST be requested before arrival and MUST remain valid until after departure; when the issuer cannot cover the stay, the system MUST schedule a re-authorization at J-30 or J-7 and show the real limit.
- **FR-012**: The pre-authorization MUST NOT debit the card; the caution status MUST be « reçue » only when the provider confirms `requires_capture`.
- **FR-013**: The host MUST be able to capture part or all of the pre-authorization, with a mandatory reason.
- **FR-014**: The host MUST be able to release the pre-authorization; the caution status MUST become « restituée ».
- **FR-015**: Every caution action MUST be audited with actor, amount, reason and provider id.
- **FR-016**: The Stripe webhook MUST process `payment_intent.succeeded`, `payment_intent.canceled` and `payment_intent.amount_capturable_updated` for cautions.
- **FR-017**: Every pre-authorization MUST carry `expire_le`; an authorization that expires before departure MUST be reported at J-1, and the caution MUST NOT stay « reçue » silently. The host MUST be offered a re-authorization, a virement, or an immediate capture with written guest consent.
- **FR-018**: Four-eyes validation MUST apply above the existing sensitive threshold.

### 3.3 US3 — Onboarding et import

- **FR-019**: The host MUST be able to start from an existing listing URL and get a prefilled draft (title, description, photos, amenities) after explicit confirmation.
- **FR-020**: The import MUST use the embedded browser on the host's own listing, at human speed, one listing at a time; it MUST NOT crawl in bulk, bypass authentication or a paywall, or store an OTA session. A copy-paste fallback MUST exist when the page cannot be read.
- **FR-021**: The onboarding MUST propose a base guide (5 sections), 5 stay messages, an iCal channel and a test booking.
- **FR-022**: The onboarding MUST show the next action and the elapsed time, based on the existing chrono.
- **FR-023**: A listing MUST NOT be publishable until the required compliance fields are present.
- **FR-024**: The test booking MUST create a real reservation flagged as test, visible in the admin, and removable.
- **FR-025**: The import MUST be replayable and MUST NOT duplicate a listing on a second run.
- **FR-026**: The host MUST be able to complete missing fields manually without losing the imported content.

### 3.4 US4 — Pricing

- **FR-027**: The host MUST be able to create named seasons with start/end dates and a multiplier.
- **FR-028**: A date MUST resolve to exactly one season; overlapping seasons MUST be refused or ordered explicitly.
- **FR-029**: The host MUST be able to set a per-channel price in two modes: a rule on the base price (fixed, +X %, -X %) or an independent fixed price. The mode MUST be configurable by the owner, the manager or the admin.
- **FR-030**: The host MUST be able to set a last-minute rule (days before arrival, discount, occupancy condition, floor).
- **FR-031**: The host MUST be able to allow a gap night with a dedicated price between two bookings.
- **FR-032**: The host MUST be able to set a weekly price or a duration discount.
- **FR-033**: The price per person and included occupants MUST be visible in the quote and the public site.
- **FR-034**: The recommendation screen MUST show the gap, the factors and the confidence, and apply only after validation.
- **FR-035**: A price change MUST be traceable (who, when, old, new, reason).

### 3.5 US5 — Inbox

- **FR-036**: WhatsApp inbound MUST be received by a signed webhook and mapped to a traveler thread.
- **FR-037**: WhatsApp outbound MUST support free text in the 24 h window and approved templates outside it.
- **FR-038**: WhatsApp media (image, document) MUST be stored and linked to the thread, with a size limit.
- **FR-039**: The thread MUST record the channel, consent, opt-out and the last inbound date.
- **FR-040**: The provider port MUST expose `lireMessages` and `envoyerMessage`; adapters that support them MUST implement them for every OTA channel the provider exposes.
- **FR-041**: An OTA message from any exposed channel MUST appear in the same thread as email/SMS/WhatsApp when the traveler matches.
- **FR-042**: The inbox MUST show unread counts, assignment, SLA and a draft AI response.
- **FR-043**: A send MUST be refused if the channel is not consented or the thread is opted out.
- **FR-044**: A failed send MUST be visible with a retry action and an error reason.

### 3.6 US6 — Guide

- **FR-045**: The guide editor MUST generate a QR code and a signed link for each listing.
- **FR-046**: The guide MUST support at least 6 languages with explicit fallback.
- **FR-047**: The guide MUST support a « Recommandations » section with places (name, category, address, description, link).
- **FR-048**: The guide MUST display local businesses from the tourism directory.
- **FR-049**: The guide MUST offer a « Contacter l'hôte » action that creates a message in the inbox.
- **FR-050**: The guide MUST remain readable offline through the PWA cache.
- **FR-051**: The guide MUST be printable/exportable as PDF.
- **FR-052**: The guide MUST NOT expose another tenant's data or an expired token.

### 3.7 US7 — Avis

- **FR-053**: The system MUST import OTA reviews when the provider exposes them, with source and external id.
- **FR-054**: A review MUST be deduplicated by `(source, external_id)`.
- **FR-055**: The system MUST compute an average by listing and by channel.
- **FR-056**: The host MUST be able to reply to a review, with an AI draft and human validation.
- **FR-057**: The system MUST send a review request at J+1 and a reminder at J+7, respecting consent.
- **FR-058**: The public site MUST display published reviews and the average.
- **FR-059**: A review removal or moderation MUST be audited.

### 3.8 US8 — Site et widget

- **FR-060**: The widget MUST support iframe, button and floating modes, with light/dark theme.
- **FR-061**: The widget MUST be documented with a copy-paste snippet and an attribution note.
- **FR-062**: The public site MUST support blog/FAQ/local pages, sitemap and JSON-LD.
- **FR-063**: The custom domain flow MUST show DNS records, verification status and certificate status.
- **FR-064**: The site MUST display a price comparator « direct vs OTA » when the OTA price is known, with a date and a source.
- **FR-065**: The comparator MUST NOT invent a price when the OTA price is unknown.
- **FR-066**: The site MUST keep 6 languages and MUST NOT regress the HTML-first rendering.
- **FR-067**: The site MUST pass the JS budget (voyageur < 50 Ko gzip, staff < 200 Ko).

### 3.9 US9 — Distribution

- **FR-068**: Each supplier capability (availability, rates, restrictions, reservations, messaging, webhooks) MUST be proven by a contract test, not just declared.
- **FR-069**: A per-channel price rule MUST be applied before push and traceable.
- **FR-070**: A rate plan mapping MUST be required when the supplier pushes multiple plans.
- **FR-071**: The system MUST alert when a channel has not pushed or pulled for a configurable duration.
- **FR-072**: A stop-sell MUST block direct booking and channel sale.
- **FR-073**: The public documentation MUST distinguish « direct certified » from « via certified provider ».
- **FR-074**: A reconciliation run MUST detect and report local/remote divergences.
- **FR-075**: No native OTA API call outside a certified provider.

### 3.10 US10 — Mobile

- **FR-076**: The PWA manifest MUST be complete (name, icons, theme, display, start_url).
- **FR-077**: The app MUST invite installation at the right moment, without blocking.
- **FR-078**: Web Push MUST be available for messages and arrivals, with consent. A native shell (Capacitor) MUST wrap the same screens in a second phase, with native push and camera, without rewriting the UI.
- **FR-079**: The guest guide and the prestataire pointage MUST work offline.
- **FR-080**: A native app decision gate MUST be documented (PWA vs Capacitor/Expo) before any native code.

### 3.11 US11 — Académie, promesse, conformité

- **FR-081**: `/hote/formation` MUST offer at least 8 short modules with progress and completion.
- **FR-082**: A public calculator MUST estimate OTA savings from listings, ADR, occupancy and commission.
- **FR-083**: A public compliance page MUST list covered obligations with proof.
- **FR-084**: A per-listing compliance dashboard MUST show registration, DPE, copropriété and tourist tax status.
- **FR-085**: The compliance dashboard MUST link to the relevant guide/source.
- **FR-086**: No compliance claim MUST be made without a dated source.

## 4. Key Entities

- **Reservation**: existing; gains mode (instant/request), schedule link, test flag.
- **EcheancePaiement**: existing; type (acompte/solde/caution), due date, status, payment link.
- **Paiement**: existing; provider id, amount, status, refund link.
- **Caution**: existing; mode (virement/empreinte), pre-auth id, captured amount, reason, status.
- **EmpreinteCarte**: provider id, amount, status (`requires_capture`, `succeeded`, `canceled`), expiry.
- **Saison**: name, start, end, multiplier, priority.
- **ReglePrixCanal**: channel, mode (fixed/percent), value, rate plan.
- **RegleLastMinute**: days before arrival, discount, occupancy threshold, floor.
- **GapNight**: listing, date, price, allowed.
- **MessageCanal**: channel, direction, external id, body, media, consent.
- **FilVoyageur**: existing; channel set, last inbound, opt-out, assignment, SLA.
- **GuideSection**: existing; gains recommendations, places, QR.
- **LieuTourisme**: existing; name, category, address, description, link.
- **AvisExterne**: source, external id, note, text, date, response.
- **DemandeAvis**: reservation, due date, channel, status.
- **FournisseurCanal**: existing; proven capabilities, health, last push/pull.
- **WidgetConfig**: tenant, mode, theme, height, title.
- **DomaineTenant**: existing; DNS records, verification, certificate.
- **ModuleFormation**: code, title, steps, progress.
- **ConformiteLogement**: listing, registration, DPE, copropriété, tax status, source date.

## 5. Success Criteria

- **SC-001**: 100 % of direct bookings in instant mode create a schedule and installments through the UI, with zero SQL insertion in e2e.
- **SC-002**: A replayed Stripe webhook produces exactly one payment, one audit line and one outbound event.
- **SC-003**: A pre-authorization can be taken, captured partially and released end-to-end in Stripe test mode, with 100 % audit coverage.
- **SC-004**: A new host reaches a published listing and a test booking in under 30 minutes, measured by the chrono.
- **SC-005**: A pilot listing with a certified provider receives an OTA booking in under 2 minutes (p95) and pushes a price in under 2 minutes (p95).
- **SC-006**: A WhatsApp inbound and an OTA message appear in the same traveler thread within 1 minute; a reply uses the correct channel.
- **SC-007**: A QR scan opens the guide in under 3 seconds on 4G, in the traveler's language, and the guide is readable offline.
- **SC-008**: An OTA review is imported and visible in `/hote/avis` within 1 hour; a J+7 request is sent once.
- **SC-009**: A button widget and a custom domain are live and verified, with 0 console errors.
- **SC-010**: A PWA install receives a push and opens the guide offline; a prestataire pointage is queued offline and synced.
- **SC-011**: The compliance dashboard shows the status of 100 % of active listings, with a dated source for each rule.
- **SC-012**: `npm run check`, `npx vitest run`, `npm run build`, `npm run db:check` and e2e `js`/`sans-js` are green at each lot.

## 6. Assumptions

- LCD V2 remains the active codebase; no V1 or `replica/` directory is recreated.
- Stripe test keys and a test webhook endpoint are available.
- A certified channel provider (Beds24 or Channex) sandbox is available for US9.
- A Meta WhatsApp Business account is available for US5; the number is configurable at platform level or per tenant, with an admin switch. Otherwise US5 ships the inbound webhook and templates behind a flag.
- OTA messaging and reviews depend on provider APIs; when absent, the UI says so. Every exposed OTA channel is integrated.
- The 6 languages of the guide are `fr, en, es, it, de, nl`.
- The host remains the merchant of record; LCD does not hold funds.
- The import uses the embedded browser on the host's own listing, one at a time, with validation; no bulk crawl, no auth bypass.
- The PWA is delivered first; a Capacitor native shell wraps the same screens in a second phase.

## 7. Out of Scope

- Building a traveler marketplace.
- A no-code website builder equivalent to Lodgify.
- A restaurant POS.
- 150+ OTA connections.
- 32 languages.
- Automatic message sending without human validation.
- Native OTA API calls outside a certified provider.
- Per-booking commission on direct sales.
