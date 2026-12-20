# Quickstart — Comblement des divergences 2026-12

```text
Statut : RECETTE PROPOSÉE
Dernière vérification : 2026-12-05
But : prouver chaque histoire sur une base locale ou un environnement de recette
```

## Pré-requis

```bash
cd v2
npm ci
cp .env.example .env.local
docker compose -f compose.dev.yml up -d   # Postgres + S3Mock + Mailpit
npm run db:migrate
npm run db:seed
npm run db:seed-demo
npm run dev
```

Variables utiles :

| Variable | Usage |
|---|---|
| `STRIPE_SECRET_KEY` | Stripe test |
| `STRIPE_WEBHOOK_SECRET` | webhook local (`stripe listen`) |
| `WHATSAPP_ENABLED` | activer WhatsApp |
| `WHATSAPP_API_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` | Meta |
| `WHATSAPP_APP_SECRET` | signature webhook |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | push |
| `FOURNISSEUR_SYNC_ENABLED` | canal |

## Scénario 1 — Paiement direct (US1)

1. Se connecter comme hôte, créer un logement publié en mode instantané avec un tarif et une taxe.
2. Ouvrir `/reserver`, choisir des dates, valider.
3. Vérifier dans `/hote/planning` : réservation + échéances acompte/solde.
4. Cliquer « Payer l'acompte », payer avec `4242 4242 4242 4242`.
5. Rejouer le webhook (`stripe events resend`) : aucun doublon.
6. Payer le solde, puis rembourser 20 % depuis `/hote/factures`.
7. Vérifier l'audit et les montants.

**Attendu** : 0 insertion SQL, 0 double paiement, statuts corrects.

## Scénario 2 — Caution (US2)

1. Créer une réservation avec caution 500 €.
2. Depuis `/hote/cautions`, prendre l'empreinte.
3. Vérifier que la carte n'est pas débitée (Stripe test).
4. Capturer 120 € avec motif « dégât ».
5. Libérer le reste.
6. Vérifier l'audit et les statuts `recue` → `retenue` → `restituee`.

**Attendu** : aucune capture > 500 €, aucune double capture, trace complète.

## Scénario 3 — Onboarding (US3)

1. Créer un compte vide.
2. Fournir le lien d'annonce ; le navigateur embarqué ouvre la page, une annonce à la fois, et préremplit le brouillon.
3. Vérifier le brouillon prérempli et les champs manquants.
4. Confirmer, suivre l'assistant, publier.
5. Lancer la réservation test.
6. Lire le chrono : durée réelle < 30 min.

## Scénario 4 — Pricing (US4)

1. Créer 3 saisons (basse, haute, très haute).
2. Ajouter une règle Airbnb +2 %.
3. Ajouter un last-minute −10 % à J-3 avec plancher.
4. Activer un gap night.
5. Vérifier le prix sur `/reserver` et dans le payload poussé.

**Attendu** : prix identique au calcul documenté, plancher respecté, gap night refusé si buffer.

## Scénario 5 — Inbox (US5)

1. Configurer un numéro WhatsApp test.
2. Envoyer un message entrant.
3. Vérifier le fil dans `/hote/messages/fils`.
4. Simuler un message OTA (fixture fournisseur) et vérifier le même fil.
5. Répondre : texte dans la fenêtre, template hors fenêtre.
6. Tester un opt-out.

**Attendu** : un fil, badges, réponse par le bon canal, refus si opt-out.

## Scénario 6 — Guide (US6)

1. Ouvrir `/hote/logements/[id]/guide`.
2. Ajouter une recommandation et un lieu touristique.
3. Télécharger le QR, le scanner.
4. Changer de langue, vérifier le repli.
5. Cliquer « Écrire à l'hôte ».
6. Couper le réseau, recharger : le guide reste lisible.

## Scénario 7 — Avis (US7)

1. Importer un avis Booking (fixture).
2. Vérifier la moyenne par logement et par canal.
3. Répondre avec un brouillon IA validé.
4. Terminer un séjour, vérifier la demande J+1 et la relance J+7.

## Scénario 8 — Site et widget (US8)

1. Coller le widget en mode bouton sur une page de test.
2. Vérifier l'ouverture, le thème et l'attribution.
3. Brancher un domaine de test, vérifier DNS et certificat.
4. Publier une page ville.
5. Vérifier le comparateur : prix connu affiché, prix inconnu masqué.

## Scénario 9 — Distribution (US9)

1. Activer un fournisseur sandbox.
2. Créer une réservation sandbox : elle doit apparaître en < 2 min.
3. Modifier un prix : le canal doit le recevoir en < 2 min.
4. Poser un stop-sell : le site et le canal refusent.
5. Couper le webhook : l'alerte de santé doit se déclencher.

## Scénario 10 — Mobile (US10)

1. Ouvrir LCD dans un navigateur compatible, installer la PWA.
2. Autoriser les notifications, envoyer un message : push reçu.
3. Ouvrir le guide hors ligne.
4. Pointer une mission sans réseau, revenir : le pointage part.
5. Installer l'enveloppe native Capacitor et vérifier les mêmes écrans, le push natif et la caméra.

## Scénario 11 — Académie et conformité (US11)

1. Ouvrir `/hote/formation`, terminer 3 modules.
2. Utiliser le calculateur public avec 3 logements, ADR 120 €, 70 % d'occupation, 15 % d'OTA.
3. Ouvrir `/hote/conformite` : statuts par logement.
4. Vérifier qu'aucune règle n'est affichée sans source datée.

## Commandes de vérification

```bash
npm run check
npx vitest run
npm run build
npm run db:check
npm run test:e2e
npm run db:test-migrations
npm run db:test-rls
```

## Preuves à conserver

- Capture d'écran datée par scénario.
- Identifiants Stripe test (`pi_`, `cs_`, `evt_`).
- Payload fournisseur et horodatage.
- Logs d'audit.
- Rapport `etat-reel` mis à jour.
