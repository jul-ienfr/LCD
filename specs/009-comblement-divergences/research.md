# Research: Comblement des divergences 2026-12

```text
Statut : RECHERCHE — décisions proposées
Dernière vérification : 2026-12-05
Source : code v2, docs/analyses/alternatives-2026-12, doc Stripe/Meta/Zendesk publique
```

## 1. Paiement direct : quel chemin ?

**Constat code.** `ReserverDirect` (`src/application/use-cases/reserver-direct.ts`) construit déjà taxe, remise, échéancier et échéances. `PayerEcheance` sait encaisser une échéance. La route `/reserver` appelle seulement `DemanderReservationDirecte`. L'e2e `reservation-directe-paiement.spec.ts` insère les échéances en SQL.

**Options.**

| Option | Avantages | Inconvénients |
|---|---|---|
| A. Brancher `ReserverDirect` + `PayerEcheance` | Réutilise le code testé, peu de risque | Touche au tunnel public |
| B. Réécrire un tunnel dédié | Contrôle total | Duplication, perte des tests |
| C. Rester en demande + facture | Simple | Ne répond pas au standard |

**Recommandation : A.** Garder `DemanderReservationDirecte` pour le mode « sur demande ». Ajouter `modeReservation: "instant" | "demande"` par logement ; les nouveaux logements sont en instantané par défaut, les existants restent en demande. Le checkout crée une session pour l'échéance due, pas pour un montant arbitraire.

**Décisions ouvertes.** Stripe Checkout vs PaymentIntent côté public : Checkout pour l'acompte/solde (hébergé, 3DS), PaymentIntent pour la caution (capture manuelle). Devise EUR uniquement.

## 2. Caution : empreinte ou virement ?

**Constat code.** `GererCaution` implémente `prendreEmpreinte`, `capturer`, `liberer`. `paiement-stripe.ts` implémente `creerEmpreinte` avec `capture_method=manual`, `capturerEmpreinte`, `annulerEmpreinte`. Aucune route n'appelle `GererCaution`. Le webhook ne traite pas `payment_intent.*`.

**Options.**

| Option | Avantages | Inconvénients |
|---|---|---|
| A. PaymentIntent manuel | Standard, pas de débit, capture partielle | Expiration 7 jours, complexité webhook |
| B. SetupIntent + débit ultérieur | Pas d'expiration | Débit non garanti, UX différente |
| C. Virement/empreinte suivie | Simple | Pas de garantie |

**Recommandation : A** avec autorisation étendue (jusqu'à 30 jours si la carte le permet). Si le séjour dépasse la fenêtre, reprendre l'empreinte à J-30 ou J-7 et la libérer/capturer après le départ. Documenter l'expiration, alerter J-1 et proposer un virement si aucune autorisation ne couvre le départ. Le virement reste disponible (`mode: "virement"`).

**Décisions ouvertes.** Faut-il prendre l'empreinte à la réservation ou à J-1 ? Recommandation : à la réservation si < 7 jours, sinon à J-7.

## 3. WhatsApp : Cloud API

**Constat code.** `whatsapp-cloud.ts` envoie du texte dans la fenêtre 24 h. `WHATSAPP_ENABLED`, `WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` existent. Aucun webhook entrant, aucun template, aucun média.

**Options.**

| Option | Avantages | Inconvénients |
|---|---|---|
| A. WhatsApp Cloud API (Meta) | Officiel, templates, webhook | Compte Meta, validation, coût |
| B. Fournisseur tiers (Twilio, 360dialog) | Plus simple | Coût, dépendance |
| C. Rester sortant | Zéro travail | Ne répond pas au standard |

**Recommandation : A**, derrière le port `MessageCanalPort`. Webhook signé `X-Hub-Signature-256`, vérification `hub.challenge`, stockage des médias dans S3, opt-in/opt-out existants dans `fil-voyageur.ts`.

**Décision tranchée.** Le numéro est configurable : plateforme LCD par défaut, ou numéro par tenant, avec un interrupteur admin. Voir `decisions.md` D3.

## 4. Messagerie OTA et avis OTA

**Constat code.** `FournisseurCanal` expose `lireMessages?` et `envoyerMessage?` ; aucun adapter ne les implémente. `avis` est interne (note, commentaire, modération), sans source ni identifiant externe.

**Options.**

| Option | Avantages | Inconvénients |
|---|---|---|
| A. Attendre que Beds24/Channex exposent messaging | Zéro contrat direct | Peut ne jamais arriver |
| B. Contrat direct Airbnb/Booking | Complet | Partenariat, délai |
| C. Email OTA + saisie assistée | Disponible | Manuel |

**Recommandation : C en v1, A en veille, B hors périmètre.** L'inbox doit afficher tous les canaux OTA que le fournisseur expose, et ne pas inventer un message absent. Pour les avis, importer via API fournisseur si disponible, sinon saisie assistée + lien.

## 5. Import d'annonce : navigateur automatisé, une annonce à la fois

**Constat code.** `/hote/import` importe des CSV de logements et de réservations. Aucun import d'annonce Airbnb.

**Options.**

| Option | Avantages | Inconvénients |
|---|---|---|
| A. Navigateur automatisé, une annonce à la fois | Automatique, validation humaine | CGU OTA, risque de suspension |
| B. Import assisté (copier-coller) | Aucun risque technique | Manuel |
| C. API partenaire | Propre | Nécessite un contrat |

**Décision : A**, avec garde-fous : navigateur embarqué, page de l'hôte, une annonce à la fois, vitesse humaine, aucune connexion ou paywall contourné, aucun stockage de session OTA. Le copier-coller reste le secours. Voir `decisions.md` D4 et D9.

## 6. Saisons et prix par canal

**Constat code.** `tarif` est par date + plan ; `definir-prix-plage` accepte une plage et des jours de semaine ; `plan-tarifaire` gère indépendant/dérivé ; `strategie-prix` gère 3 stratégies. Aucune entité `saison`, aucune règle par canal.

**Options.**

| Option | Avantages | Inconvénients |
|---|---|---|
| A. Saison nommée au-dessus des prix par date | Lisible, réutilisable | Migration, priorité à définir |
| B. Étiqueter les plages existantes | Pas de migration | Moins lisible |
| C. Multiplicateur par mois | Simple | Moins fin |

**Recommandation : A et B.** Prix par canal en deux modes configurables : règle sur le prix de base (`+X %`, `-X %`, fixe) ou prix indépendant par canal. Le site direct garde le prix de base. Le mode est choisi par le gestionnaire/propriétaire/admin. Voir `decisions.md` D6.

**Gap night.** Autoriser une nuit isolée si le buffer ménage le permet ; le buffer prime. Prix dédié ou prix normal + remise.

## 7. Mobile : PWA d'abord, natif ensuite

**Constat code.** `static/sw.js`, `register-sw.js`, manifest, PWA offline pour le voyageur et le prestataire. Pas de push, pas d'invitation à installer. Les concurrents ont des apps natives.

**Options.**

| Option | Avantages | Inconvénients |
|---|---|---|
| A. PWA + Web Push | Coût faible, même code | iOS limité |
| B. Capacitor | App store, caméra, push | Build, review, maintenance |
| C. Expo/React Native | UX native | Réécriture |

**Décision : A puis B.** On livre la PWA + push en premier, puis une enveloppe Capacitor autour des mêmes écrans, avec push natif et caméra. Pas de réécriture UI. Voir `decisions.md` D7.

## 8. QR, PDF, guide

**Constat code.** `guide/[token]` rend 5 sections × 6 langues. `wifi-partage` génère déjà un QR WiFi. Pas de QR guide, pas de recommandations, pas de commerces.

**Recommandation.** Ajouter une lib QR MIT (`qrcode`) côté serveur, générer un PNG/SVG dans l'écran guide, réutiliser le composant WiFi. Le PDF utilise le rendu existant (`pdf-facture`/`pdf-releve`). Les recommandations sont des `lieux_tourisme` existants + un nouveau type `recommendation` si besoin.

## 9. Avis : modèle

**Constat code.** `avis` a `tenantId`, `logementId`, `reservationId`, `ref`, `nom`, `note`, `commentaire`, `statut`. Pas de `source`, `externalId`, `dateExterne`, `reponse`.

**Recommandation.** Ajouter `source` (`interne|airbnb|booking|vrbo|google`), `externalId`, `dateExterne`, `reponse`, `repondLe`. Dédupliquer par `(tenant, source, externalId)`. La moyenne reste calculée par logement et par canal.

## 10. Domaine et widget

**Constat code.** `/api/widget` rend une iframe ; `static/widget.js` l'insère. `/api/domaine` et la procédure Caddy existent. Pas de mode bouton/flottant, pas de vérification DNS guidée.

**Recommandation.** Étendre `widget.js` avec `data-mode="button|floating|iframe"`, `data-theme="light|dark"`, `data-label`. Ajouter un écran de vérification DNS (TXT/CNAME) et un état de certificat. Le comparateur de prix est un composant public qui n'affiche que les prix OTA connus et datés.

## 11. Conformité

**Constat code.** `annonce`/`conformiteAnnonce`, `tourisme` (lieux), `fiscal` (taxe), `factur-x`, `fec`, `police`. Pas de tableau de conformité par logement.

**Recommandation.** Nouvelle table `conformite_logements` (enregistrement, DPE, copropriété, taxe, source, date) et un écran `/hote/conformite`. Les règles sont des données datées, pas des textes en dur. Aucune promesse sans source.

## 12. Décisions avant le code

Les décisions sont suivies dans `decisions.md` :

| # | Décision | État | Porteur |
|---|---|---|---|
| D1 | Mode de réservation par défaut | **Tranché** : par logement, instantané par défaut | produit |
| D2 | Caution : avant le séjour, expirée après le départ | **Tranché** : autorisation étendue + reprise J-30/J-7 | produit |
| D3 | Numéro WhatsApp | **Tranché** : configurable, plateforme ou tenant, choix admin | ops |
| D4 | Import Airbnb | **Tranché** : navigateur automatisé, une annonce à la fois | juridique |
| D5 | OTA messaging | **Tranché** : tous les canaux exposés + fallback email | produit |
| D6 | Prix par canal | **Tranché** : règle ou prix indépendant, selon gestionnaire | produit |
| D7 | PWA vs natif | **Tranché** : PWA d'abord, natif Capacitor ensuite | produit |
| D8 | Caution lointaine | **Tranché par défaut** : autorisation étendue + reprise J-30/J-7 | produit |
| D9 | Portée exacte de l'automatisation navigateur | **Tranché par défaut** : une annonce à la fois | juridique |
| D10 | Seuil quatre yeux caution | **Tranché par défaut** : seuil existant | finance |
| D11 | Ordre PWA / natif | **Tranché par défaut** : PWA d'abord, natif ensuite | produit |

## 13. Références

- Code : `v2/src/application/use-cases/reserver-direct.ts`, `payer-echeance.ts`, `gerer-caution.ts`
- Code : `v2/src/infrastructure/adapters/paiement-stripe.ts`
- Code : `v2/src/domain/fil-voyageur.ts`, `guide-voyageur.ts`, `avis.ts`, `tarif.ts`
- Analyse : `docs/analyses/alternatives-2026-12/02-tot-ora.md`, `06-lodgify.md`, `08-amenitiz.md`
- Plan : `docs/plans/PLAN-COMBLEMENT-DIVERGENCES-2026-12.md`
- Stripe : PaymentIntent `capture_method=manual`, Checkout Sessions
- Meta : WhatsApp Cloud API, webhook `messages`, templates
