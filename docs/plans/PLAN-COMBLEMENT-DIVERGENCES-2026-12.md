# Plan de comblement des divergences — alternatives 2026-12

```text
Statut : PLAN — proposé, non exécuté
Propriétaire : fondateur
Dernière vérification : 2026-12-05
Source : docs/analyses/alternatives-2026-12/ (8 fiches + features.csv)
Périmètre : tout ce que les concurrents font et que LCD ne fait pas, ou fait partiellement
SpecKit : specs/009-comblement-divergences/ (spec, plan, research, data-model, contrats, quickstart, tasks)
```

## 0. Comment lire ce plan

Chaque divergence est classée dans une seule case :

| Statut | Sens | Ce qu'on fait |
|---|---|---|
| **ABSENT** | La fonction n'existe pas dans LCD | Créer |
| **PARTIEL** | Le domaine, le port ou une partie de l'écran existe, mais la chaîne n'est pas complète | Finir et brancher |
| **EXTERNE** | Dépend d'un contrat, d'une certification ou d'un compte tiers | Préparer, ne pas promettre |
| **À NE PAS FAIRE** | Existe chez un concurrent mais hors périmètre LCD | Assumer |

Une divergence n'est « réglée » que lorsque le critère de recette est vert, pas quand le code existe. Le plan distingue donc **le code déjà là** de **la chaîne utilisateur complète**.

## 1. Synthèse — les 12 écarts qui comptent

| # | Écart | Statut | Impact | Lot |
|---|---|---|---|---|
| 1 | Distribution OTA certifiée en direct | EXTERNE/PARTIEL | Bloque la vente au-delà de 10–20 lots | L1 |
| 2 | Paiement à la réservation complet (acompte, solde, caution, remboursement) | **PARTIEL critique** | Le tunnel direct ne tient pas sa promesse | L2 |
| 3 | Caution par empreinte Stripe | **PARTIEL critique** | Codée, aucune route ne l'utilise | L2 |
| 4 | Prélèvement/remboursement caution et événements `payment_intent` | ABSENT | La caution reste manuelle | L2 |
| 5 | Import d'une annonce Airbnb en un lien | ABSENT | Onboarding trop lent | L3 |
| 6 | Emails de séjour déclenchés sans intervention | PARTIEL | Les brouillons existent, l'envoi auto non | L3 |
| 7 | Inbox OTA (Airbnb/Booking) + WhatsApp entrant | PARTIEL/EXTERNE | Premier coût caché d'une conciergerie | L4 |
| 8 | Prix par canal, saisons, last-minute, gap night | PARTIEL | Pricing moins lisible que Tot-Ora/Amenitiz | L5 |
| 9 | Guide voyageur enrichi (QR, recommandations, commerces) | PARTIEL | Guide actuel = 5 sections texte | L6 |
| 10 | Avis OTA importés + relance d'avis | PARTIEL | Réputation non pilotée | L7 |
| 11 | App mobile native | ABSENT | Argument visible des concurrents | L8 |
| 12 | Onboarding « 30 jours » avec import et référent | PARTIEL | Time-to-value trop long | L3 |

## 2. Ce qui existe déjà et qu'il suffit de brancher (quick wins)

Ces points sont les plus rentables : le code est écrit, testé parfois, mais **aucune route ne l'appelle**.

| # | Brique | Où elle est | Ce qui manque | Effort |
|---|---|---|---|---|
| Q1 | `ReserverDirect` (nuitées + taxe + remise + échéancier acompte/solde/caution) | `src/application/use-cases/reserver-direct.ts` | La route `/reserver` appelle `DemanderReservationDirecte`, pas `ReserverDirect` | S |
| Q2 | `PayerEcheance` (encaisse une échéance, idempotent) | `src/application/use-cases/payer-echeance.ts` | Aucun appelant ; aucun lien avec le webhook Stripe | S |
| Q3 | `GererCaution` (empreinte, capture, libération) | `src/application/use-cases/gerer-caution.ts` | Aucune route ; l'écran `/hote/cautions` ne fait que changer des statuts | M |
| Q4 | `creerEmpreinte`, `capturerEmpreinte`, `annulerEmpreinte` | `src/infrastructure/adapters/paiement-stripe.ts` | Le webhook ne traite que `checkout.session.*` et `charge.dispute.*` ; pas `payment_intent.*` | M |
| Q5 | Guide voyageur 5 sections × 6 langues | `src/domain/guide-voyageur.ts`, `/guide/[token]` | Pas de QR code, pas de recommandations, pas de commerces | M |
| Q6 | Avis internes + modération | `/hote/avis`, `/avis/[token]` | Pas d'avis OTA, pas de relance automatique | M |
| Q7 | WhatsApp sortant | `whatsapp-cloud.ts`, `/hote/messages/fils/[id]` | Pas d'entrant, pas de modèles, pas de médias | M |
| Q8 | Emails de séjour en brouillon | `/api/cron/messages-auto` | Pas d'envoi automatique (choix assumé) | S/M |
| Q9 | Widget iframe | `/api/widget`, `static/widget.js` | Pas de mode « bouton » ni de thème | S |
| Q10 | PWA + service worker | `static/sw.js`, `register-sw.js` | Pas d'installation guidée, pas de push | S/M |

## 3. Les lots

### L1 — Distribution temps réel

**Constat.** Lodgify, Amenitiz et Tot-Ora connectent les OTA en direct. LCD passe par Beds24, Channex, Smoobu, Hostport et Nobeds, ou par iCal. La promesse « temps réel » n'est tenue que si le fournisseur est actif et correctement mappé.

**Existe déjà.** Port `FournisseurCanal` (`pousserTarifs`, `pousserRestrictions`, `lireReservations`, webhooks), 5 adapters, `/supervision/fournisseurs`, `/hote/planning/canaux`, réconciliation, santé, buffer 0–7 j.

**À faire.**

1. **Cartographier les capacités réelles par fournisseur** : écriture dispo, tarifs, restrictions, lecture résa, webhooks, messaging. Aujourd'hui `fournisseur.ts` donne des capacités déclaratives ; il faut les prouver par un test de contrat sandbox.
2. **Prix par canal** : ajouter un champ de règle par canal (`+2 %`, `-5 %`, prix fixe) dans `canaux` et l'appliquer dans `pousserTarifs`. Tot-Ora et Amenitiz le font.
3. **Mapping des plans tarifaires** : `externalRatePlanId` existe ; le rendre obligatoire quand le fournisseur pousse plusieurs plans.
4. **Santé et alertes** : ajouter une alerte quand un canal n'a pas poussé depuis X heures, et un écran « dernier push / dernier pull / erreur ».
5. **Certification** : ne pas promettre Airbnb/Booking natif sans contrat ; documenter les fournisseurs certifiés et leurs limites.

**Critère de recette.** Un logement pilote avec Beds24 ou Channex : une réservation OTA arrive dans LCD en < 2 min, un changement de prix part en < 2 min, un stop-sell bloque la vente sur le canal. Preuve : `tests/contract/fournisseurs` + e2e `canaux-temps-reel`.

**Dépendance.** Clés sandbox Beds24/Channex (déjà attendues par la spec 005).

**Effort.** M (2–3 semaines), dont une partie bloquée par les clés.

---

### L2 — Paiement à la réservation et caution

**Constat.** C'est le plus gros écart entre le code et l'usage. `ReserverDirect` construit un échéancier acompte/solde/caution, `PayerEcheance` sait encaisser une échéance, `GererCaution` sait prendre une empreinte, capturer et libérer. **Aucune route ne les appelle.** La route `/reserver` crée une demande via `DemanderReservationDirecte` (sans échéancier ni paiement) ; l'e2e `reservation-directe-paiement.spec.ts` insère les échéances **à la main en SQL** pour tester l'affichage. Le webhook Stripe ne traite que `checkout.session.*` et les litiges : une capture d'empreinte (`payment_intent.succeeded`) est ignorée.

**À faire.**

1. **Brancher `ReserverDirect` dans `/reserver`** : créer la réservation, la taxe, la remise, l'échéancier et les échéances dans une seule transaction ; garder `DemanderReservationDirecte` pour le mode « sur demande ».
2. **Créer la session Stripe de l'échéance due** : `/reserver/[ref]/checkout` doit appeler `PayerEcheance` après confirmation du webhook, pas seulement créer une session.
3. **Traiter `payment_intent.succeeded` / `payment_intent.canceled`** dans le webhook : marquer l'échéance payée, la caution capturée ou libérée, tracer l'événement.
4. **Exposer `GererCaution` dans `/hote/cautions`** : boutons « Prendre l'empreinte », « Capturer », « Libérer », avec motif obligatoire et confirmation.
5. **Remboursements** : route `/hote/factures/[id]/rembourser` ou action sur l'échéance, avec trace Stripe et audit.
6. **Relances d'impayés** : le cron `relances` existe ; le brancher sur les échéances en retard et les emails.
7. **Mode de réservation** : ajouter un réglage par logement « instantanée / sur demande » ; aujourd'hui la demande est le seul chemin.
8. **Tests** : e2e sans SQL manuel, webhook signé simulé, double livraison, échec de capture.

**Critère de recette.** Un voyageur réserve sur `/reserver`, paie l'acompte, le solde est encaissé à J-X, la caution est préautorisée puis libérée ; un remboursement partiel est tracé. Preuve : e2e `reservation-directe-paiement` sans insertion SQL + tests webhook.

**Effort.** L (3–5 semaines). **Priorité P0.**

---

### L3 — Onboarding et import

**Constat.** Tot-Ora importe une annonce Airbnb en collant un lien. LCD importe des CSV de logements et de réservations (`/hote/import`), mais pas une annonce existante. L'onboarding LCD mesure le temps entre les étapes (`chrono-onboarding`) mais ne guide pas l'import.

**À faire.**

1. **Import d'annonce par lien** : récupérer titre, description, photos, équipements, règlement, adresse approximative. Vérifier les CGU d'Airbnb et ne pas scraper : soit un import assisté par l'utilisateur (copier-coller de champs), soit une saisie guidée. **Ne pas automatiser un scraping.**
2. **Assistant d'onboarding** : 5 étapes — logement, copropriété, calibrage prix, canaux, réservation test. Le chrono existe ; ajouter un écran « prochaine action » et un référent.
3. **Import iCal existant** : le rendre accessible dès l'onboarding, pas seulement dans `/hote/planning/canaux`.
4. **Modèles de messages et de guide préremplis** : à l'import, proposer un guide de base et les 5 emails de séjour.
5. **Checklist de lancement** : « prêt à recevoir une réservation » avec preuve (site publié, paiement actif, canal connecté, test réussi).

**Critère de recette.** Un nouvel hôte crée un logement et obtient un site publié, un canal iCal et une réservation test en < 30 min. Preuve : e2e `onboarding` + chrono.

**Effort.** M (2–3 semaines).

---

### L4 — Inbox unifiée OTA et WhatsApp

**Constat.** LCD a une inbox email/SMS + fils internes. WhatsApp sortant existe (`whatsapp-cloud.ts`), mais uniquement en texte, dans la fenêtre de 24 h, sans entrant, sans modèles, sans médias. Le port fournisseur expose `lireMessages` et `envoyerMessage` ; **aucun adapter ne les implémente** et aucune route ne les appelle.

**À faire.**

1. **WhatsApp entrant** : webhook Meta (`messages`, `statuses`), vérification de signature, création/mise à jour du fil, pièces jointes, opt-in/opt-out. Aujourd'hui le webhook n'existe pas.
2. **Modèles WhatsApp** : messages hors fenêtre 24 h, validation Meta, variables de réservation.
3. **Messagerie OTA via fournisseur** : brancher `lireMessages`/`envoyerMessage` sur Beds24/Channex quand ils l'exposent ; sinon documenter l'absence et garder l'email OTA.
4. **Inbox unique** : un fil par voyageur, badges non-lus, assignation, SLA, brouillon IA, pièces jointes. Une partie existe (`/hote/fils`, `/hote/messages`) ; ajouter les canaux OTA/WhatsApp.
5. **Anti-spam et consentement** : le domaine `fil-voyageur` gère déjà l'opt-out SMS/WhatsApp ; l'étendre aux messages OTA.
6. **Traduction** : le traducteur LLM existe ; l'exposer dans l'inbox.

**Critère de recette.** Un message WhatsApp entrant crée un fil, un message OTA arrive dans le même fil, une réponse part avec le bon canal et le bon consentement.

**Effort.** L (3–4 semaines). **Dépendance Meta** pour WhatsApp.

---

### L5 — Pricing

**Constat.** LCD a des prix par date, des plages avec filtre jour de semaine, des plans tarifaires dérivés, 3 stratégies ±8/0/+10, des recommandations (locales ou PriceLabs) avec facteurs et confiance. Il manque : saisons nommées, prix par canal, last-minute, gap night, prix à la semaine.

**À faire.**

1. **Saisons nommées** : objet `saison` (nom, dates, multiplicateur) au-dessus des prix par date ; l'écran `/hote/prix` peut déjà poser des plages, mais il manque le nom et la réutilisation.
2. **Prix par canal** : règle `+X %` / `-X %` / prix fixe par canal (voir L1).
3. **Last-minute** : règle « à J-X, appliquer -Y % si occupation < Z % », avec plancher.
4. **Gap night** : accepter une nuit isolée entre deux réservations avec un prix dédié ; aujourd'hui le buffer ménage bloque parfois la nuit.
5. **Prix à la semaine** : `prixSemaine` ou remise durée dans le plan tarifaire.
6. **Prix par personne** : déjà présent (`prixParPersonneCentimes`, `personnesIncluses`) ; l'exposer dans le site et le devis.
7. **Écran « pourquoi ce prix »** : les recommandations affichent déjà l'écart, les facteurs et la confiance ; ajouter une explication lisible et un historique.

**Critère de recette.** Un logement a 3 saisons, un prix Airbnb +2 %, un last-minute -10 % à J-3, un gap night accepté ; le site direct et le canal reçoivent les bons prix.

**Effort.** M (2–3 semaines).

---

### L6 — Guide voyageur enrichi

**Constat.** Le guide LCD est un texte par section (arrivée, WiFi, séjour, départ, urgence) × 6 langues, avec lien signé 60 jours. Driing vend un livret créé en 24 h, avec QR, recommandations, activités, contact, et un chiffre de +15 % de réservations. Localoge affiche des commerces locaux.

**À faire.**

1. **QR code du guide** : générer un QR (lib) dans `/hote/logements/[id]/guide`, l'imprimer/PDF, l'inclure dans l'email d'arrivée. La WiFi a déjà un QR (`wifi-partage`) ; réutiliser le composant.
2. **Sections supplémentaires** : « Recommandations » (restaurants, activités, commerces), « Quartier », « Urgence » enrichie, « Règles ». Aujourd'hui 5 sections fixes.
3. **Fiches lieux** : reprendre `/hote/tourisme` (lieux touristiques) et les afficher dans le guide avec carte/photo/description.
4. **Commerces locaux** : un annuaire léger (restaurants, activités) par ville, comme Localoge Pro ; pas de commission, juste de la visibilité.
5. **Contact direct** : bouton « Écrire à l'hôte » depuis le guide, vers l'inbox.
6. **Mode hors ligne** : le guide est déjà servi par la PWA ; vérifier le cache et le fallback.
7. **Partage** : lien signé + QR + bouton « Ajouter à l'écran d'accueil ».

**Critère de recette.** Le voyageur scanne le QR, voit le guide dans sa langue, ouvre une recommandation et écrit à l'hôte sans compte.

**Effort.** M (2 semaines).

---

### L7 — Avis et réputation

**Constat.** LCD a des avis internes (note 1–5, commentaire, modération) et une page publique. Il n'importe pas les avis OTA, ne relance pas automatiquement, et ne agrège pas la réputation multi-canal.

**À faire.**

1. **Import des avis OTA** via fournisseur (si exposé) ou saisie assistée ; stocker `source`, `canal`, `externalId`, `note`, `texte`, `date`.
2. **Agrégation** : note moyenne par logement et par canal, évolution, alertes baisse.
3. **Relance d'avis** : email J+1 (déjà en brouillon) avec lien direct ; relance J+7 si pas d'avis.
4. **Réponse aux avis** : brouillon IA + validation humaine, publication sur le canal si l'API le permet.
5. **Affichage site** : les avis vérifiés sont déjà publiés ; ajouter un widget « note globale » et les derniers avis.

**Critère de recette.** Un avis Booking importé apparaît dans `/hote/avis`, la note moyenne se met à jour, une relance part à J+7.

**Effort.** M (2 semaines). **Dépendance** API OTA.

---

### L8 — Application mobile

**Constat.** GreenGo, Localoge, Amenitiz et Lodgify ont une app native ; LCD a une PWA avec service worker. La PWA est un choix assumé, mais l'app reste un argument pour les propriétaires et les prestataires.

**À faire.**

1. **Décision** : PWA installable + Web Push, ou app native (Capacitor/Expo). Recommandation : **PWA d'abord**, app native seulement si un partenaire ou un besoin terrain le prouve.
2. **PWA** : manifest complet (icônes, thème, `display: standalone`), invitation à installer, mode hors ligne, push pour messages/arrivées.
3. **App native (option)** : enveloppe Capacitor autour des écrans existants, notifications push, caméra pour les photos de ménage, mode hors ligne. Ne pas réécrire l'UI.
4. **Prestataires** : l'app terrain existe déjà en PWA hors ligne (`/presta` + file de pointage) ; l'inclure dans l'enveloppe.

**Critère de recette.** Un propriétaire installe la PWA, reçoit une notification d'arrivée, ouvre le guide hors ligne ; un prestataire pointe sans réseau.

**Effort.** S pour la PWA, L pour le natif.

---

### L9 — Site direct et conversion

**Constat.** LCD a un site public, 6 thèmes, 6 langues, un widget iframe, Stripe. Lodgify a un builder no-code, 32 langues, blog, avis, domaine. Amenitiz a un site packagé. Boostly vend un site + marketing.

**À faire.**

1. **Widget** : ajouter un mode bouton/flottant, un thème clair/sombre, et la documentation d'intégration. Aujourd'hui iframe uniquement.
2. **Pages** : blog/actualités, FAQ, page « tarifs », page « avis », page « à propos ». Une partie existe (`/tarifs`, `/aide`) ; ajouter le blog et les avis.
3. **SEO** : sitemap et JSON-LD existent ; ajouter les pages locales (ville) et les avis.
4. **Domaine** : la procédure Caddy existe ; ajouter un écran de vérification DNS et un certificat automatique.
5. **Comparateur de prix** : « ce que vous payez sur Airbnb/Booking vs en direct », inspiré de Driing. C'est un widget de conversion, pas un moteur.
6. **Multilingue** : 6 langues suffisent ; ne pas aller à 32.

**Critère de recette.** Un hôte branche son domaine, publie une page locale, intègre le widget bouton, et le comparateur affiche un écart crédible.

**Effort.** M (2–3 semaines).

---

### L10 — Marketing, formation, communauté

**Constat.** Boostly vend une académie (48 modules), du coaching, une communauté, une garantie 65 %. Amenitiz a The Hotel Club. LCD a `/hote/formation` avec des modules et une progression, mais pas de communauté ni de promesse chiffrée.

**À faire.**

1. **Académie LCD** : 8–12 modules courts (créer un logement, fixer ses prix, répondre aux voyageurs, préparer le ménage, gérer un litige, fiscalité). Le module existe ; ajouter le contenu et un parcours.
2. **Promesse chiffrée** : « X % de direct en 90 jours » ou « économie OTA calculée », avec un calculateur public.
3. **Communauté** : un espace clients (pas un Facebook group) pour partager les questions et les modèles ; modéré.
4. **Onboarding accompagné** : un référent, 2 appels, une checklist. Voir L3.
5. **Preuves** : études de cas clients, chiffres réels, témoignages.

**Critère de recette.** Un nouvel hôte termine 3 modules et obtient une recommandation de prix personnalisée.

**Effort.** M (contenu) + S (produit).

---

### L11 — Conformité et confiance

**Constat.** Amenitiz en fait une page : RGPD, PCI-DSS, NF525, facturation électronique, taxe de séjour. LCD a déjà Factur-X, FEC, taxe de séjour, police, RGPD, mais ne le raconte pas.

**À faire.**

1. **Page publique « Conformité »** : lister les obligations couvertes (Factur-X, FEC, taxe de séjour, fiche de police, RGPD, PCI via Stripe) avec la preuve.
2. **Centre d'aide** : articles courts par obligation.
3. **Statut de conformité par logement** : enregistrement, DPE, copropriété, taxe — un tableau de bord « prêt à louer ».
4. **Facturation électronique 2026/2027** : vérifier la passerelle PDP et documenter l'échéance.

**Critère de recette.** Un hôte voit, pour chaque logement, les obligations remplies et celles qui manquent.

**Effort.** S/M.

---

## 4. Ce qu'il ne faut pas faire

| Tentation | Pourquoi non |
|---|---|
| Construire une place de marché voyageurs | Changement de métier ; GreenGo et Localoge ont déjà l'acquisition |
| Cloner le builder no-code de Lodgify | LCD n'a pas l'équipe ; le site actuel suffit |
| Ajouter un POS restaurant | Hors périmètre conciergerie ; Amenitiz le fait pour les hôtels |
| Promettre 150 OTA | La plupart sont inutiles en France ; les fournisseurs certifiés suffisent |
| Passer à 32 langues | Coût de maintenance ; 6 langues couvrent le marché |
| Envoyer des messages sans validation humaine | Le modèle LCD est 1-tap humain tracé ; ne pas copier l'envoi auto |
| Scraper Airbnb pour l'import | CGU et risque juridique ; import assisté uniquement |
| Facturer une commission sur le direct | Le modèle LCD est l'abonnement conciergerie |

## 5. Séquencement proposé

| Vague | Lots | Durée | Objectif |
|---|---|---|---|
| **V1 — Réparer la promesse** | Q1, Q2, Q3, Q4, L2 | 4–6 semaines | Le tunnel direct encaisse vraiment, la caution fonctionne |
| **V2 — Réduire le time-to-value** | L3, L4, Q5, Q6 | 4–6 semaines | Un hôte est opérationnel en 30 min, l'inbox couvre WhatsApp |
| **V3 — Différencier** | L5, L6, L7 | 4–6 semaines | Pricing lisible, guide enrichi, réputation pilotée |
| **V4 — Distribution et scale** | L1, L8, L9, L10, L11 | 6–8 semaines | Canaux certifiés, mobile, acquisition, conformité |

Les vagues V1 et V2 peuvent se chevaucher si deux personnes travaillent en parallèle ; V1 est bloquante pour toute promesse commerciale.

## 6. Estimation et dépendances

| Lot | Effort | Dépendance | Risque |
|---|---|---|---|
| L1 Distribution | M | Clés sandbox Beds24/Channex, contrats | Moyen : les capacités fournisseur varient |
| L2 Paiement/caution | L | Stripe test, décision mode instantané | Élevé : touche à l'argent |
| L3 Onboarding | M | Aucune (import assisté) | Faible |
| L4 Inbox | L | Meta WhatsApp, API OTA | Moyen : CGU et fenêtre 24 h |
| L5 Pricing | M | Aucune | Faible |
| L6 Guide | M | Aucune | Faible |
| L7 Avis | M | API OTA | Moyen |
| L8 Mobile | S/L | Décision PWA vs natif | Faible si PWA |
| L9 Site | M | DNS/Caddy | Faible |
| L10 Marketing | M | Contenu, clients pilotes | Faible |
| L11 Conformité | S/M | PDP | Faible |

## 7. Critères de recette transverses

- **Aucun écran sans preuve** : chaque lot livre un test domaine/application, un test e2e et une preuve manuelle datée.
- **Aucun débit sans idempotence** : paiement, caution, remboursement ont une `ref` stable et un test de double livraison.
- **Aucun envoi automatique non validé** : les messages restent des brouillons validés par un humain, sauf décision explicite.
- **Aucune promesse OTA non contractuelle** : la page publique distingue « connecté en direct » et « via fournisseur certifié ».
- **Aucune régression** : `npm run check`, `npm test`, `npm run build`, e2e `js` et `sans-js` verts à chaque lot.

## 8. Ce qui manque encore pour chiffrer

- Le nombre de lots réellement vendus et le nombre de logements par client (pour prioriser L1/L8).
- Le budget pour un fournisseur certifié (Beds24/Channex) et un compte Meta WhatsApp.
- La décision « app native ou PWA ».
- La liste des clients pilotes pour testers L2/L3.

## 9. Annexes

- Analyse source : `docs/analyses/alternatives-2026-12/00-synthese.md`
- Matrice : `docs/analyses/alternatives-2026-12/features.csv`
- Spec 002 (parité Lodgify) : `specs/002-parite-lodgify/spec.md`
- Matrice FR : `specs/002-parite-lodgify/matrice-fr.md`
- Analyse Lodgify : `docs/analyses/LODGIFY-VS-LCD-2026-11.md`
- PSP alternatifs : `docs/analyses/PSP-ALTERNATIVES-2026-12.md`
- Registre REA : `docs/registres/teardowns-rea.md`
