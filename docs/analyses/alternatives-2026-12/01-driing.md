# 01 — Driing

```text
Statut : ACTIF — veille publique
Dernière vérification : 2026-12-05
URL observée : https://www.driing.co/
Ancienne URL : https://driing.io/ (NXDOMAIN)
Méthode : pages publiques + inscription non finalisée ; aucun compte créé
```

## 1. Identité et positionnement

Driing se présente comme **« la location de vacances au prix juste »** : une alternative aux plateformes classiques qui met en relation directe voyageurs et hôtes, **sans commission ni intermédiaire**. Le site affiche trois promesses :

- **Prix plus justes** : « économisez en moyenne 17–20 % par séjour, et parfois jusqu'à 40 % » ;
- **Comparatif clair** : chaque annonce affiche la différence de prix avec Airbnb, Booking et les autres plateformes ;
- **Hôtes vérifiés** : chaque logement est contrôlé avant publication ; la fiche indique aussi les plateformes où le logement est déjà présent, pour rassurer le voyageur.

Le discours est anti-OTA mais pas anti-hôte : l'hôte « conserve 100 % de ses revenus », fixe ses prix et communique directement avec ses voyageurs.

**Changement de domaine.** `driing.io`, l'URL du screening de novembre, ne résout plus (NXDOMAIN au 2026-12-05, aucun snapshot Wayback). Le service est vivant sur **`driing.co`**. C'est la première correction à retenir : une veille qui garde `.io` observe un domaine mort.

## 2. Modèle économique

| Élément | Ce qui est public | Statut de preuve |
|---|---|---|
| Commission sur réservation | **0 %** ; « chaque réservation vous revient à 100 % » | Page d'inscription hôte, 2026-12-05 |
| Adhésion hôte | **49,98 € HT/an par logement**, sans commission sur les réservations | Page anglaise, 2026-12-05 |
| Promotion | Black Friday **-50 % sur l'adhésion annuelle**, code `FRIDAY50` | Bandeau homepage, 2026-12-05 |
| Livret d'accueil digital | Abonnement mensuel ou annuel ; prix non affiché publiquement | Pages livret, 2026-12-05 |
| Annuaire de conciergeries | Gratuit pour le voyageur ; modèle de lead gen pour les conciergeries | Page « Trouver une conciergerie » |
| Paiement du séjour | **Hors plateforme** : le voyageur paie directement l'hôte | Flux « demandez, échangez, payez l'hôte » |

Le modèle est donc **l'inverse d'une OTA** : pas de commission prélevée sur la transaction, mais une adhésion hôte et des produits annexes. C'est économiquement fragile si le volume de leads est faible, mais très lisible pour un hôte qui déteste les commissions.

## 3. Les trois produits

### 3.1 La place de marché directe

- Recherche par destination, dates, nombre de voyageurs.
- Pages par région et par département (SEO local) : Corse, Provence-Alpes-Côte d'Azur, Auvergne-Rhône-Alpes, Occitanie, etc.
- Fiches logement avec photos, prix, comparaison avec les plateformes, contacts de l'hôte.
- Demande de réservation **ou** appel direct **ou** formulaire : Driing ne prend pas la main sur la transaction.
- Vérification des hôtes et des annonces avant mise en ligne.
- Blog, activités locales, partenaires, page « Notre histoire », label French Tech.

### 3.2 Le livret d'accueil digital

C'est le produit le plus abouti et le plus rentable en apparence :

- Livret **créé pour l'hôte en moins de 24 h** après souscription (service fait main, pas self-service pur).
- Application mobile / web app accessible par **lien ou QR code**.
- Présentation du logement, consignes, recommandations locales, activités, restaurants, contact de l'hôte.
- Personnalisation, modification instantanée, suppression des documents imprimés.
- Chiffres marketing : **4 h/semaine gagnées, +15 % de réservations, +20 % de satisfaction** (chiffres annoncés par Driing, non audités).
- Fonctionne comme un produit autonome : un hôte peut acheter le livret sans passer par la place de marché.

### 3.3 L'annuaire de conciergeries

- Annuaire de conciergeries par région, avec profils et services.
- Formulaire « confiez-nous la recherche de votre conciergerie idéale » : Driing joue le rôle de **lead gen** pour les conciergeries.
- Les conciergeries peuvent créer une fiche (« Mettre votre conciergerie ») et être contactées par des propriétaires.
- Pour LCD, c'est une **source potentielle de mandats** : une conciergerie peut être listée, mais aussi utiliser Driing pour trouver des propriétaires.

## 4. Écrans et fonctions observés

| ID | Écran / zone | Ce qu'on y trouve | État |
|---|---|---|---|
| S01 | Accueil | Recherche, promesse prix, comparatif, outils hôtes, FAQ | Public |
| S02 | Recherche / destinations | Filtres destination, dates, voyageurs ; pages régions/départements | Public |
| S03 | Fiche logement | Photos, prix, comparaison OTA, contact hôte, plateformes où le bien est présent | Public |
| S04 | Demande de réservation | Formulaire / appel / échange direct | Public (compte possible) |
| S05 | Inscription hôte | Prénom, email, mot de passe ; choix annonce ou livret | Public |
| S06 | Livret d'accueil | Présentation, consignes, recommandations, contact, QR/lien | Public (démo) |
| S07 | Annuaire conciergeries | Recherche, profils, demande de mise en relation | Public |
| S08 | Inscription conciergerie | Fiche, services, zone, contact | Public |
| S09 | Blog / activités | Contenus SEO, recommandations locales | Public |
| S10 | Espace hôte connecté | Gestion annonce, demandes, livret | **Non observé** (compte) |

## 5. Flux d'usage

### F01 — Voyageur : trouver et réserver en direct

```
S01 recherche (destination, dates, voyageurs)
  -> S02 résultats + pages locales
  -> S03 fiche + comparatif de prix vs Airbnb/Booking
  -> S04 demande / appel / formulaire
  -> l'hôte valide et échange directement
  -> paiement direct à l'hôte (hors Driing)
```

Points d'attention : pas de paiement sécurisé, pas de contrat, pas de caution, pas de protection voyageur. La confiance repose sur la vérification de l'annonce et la réputation externe.

### F02 — Hôte : publier et recevoir des demandes

```
S05 inscription
  -> choix « annonce » ou « livret »
  -> vérification de l'annonce par Driing
  -> publication
  -> réception de demandes / appels
  -> échange direct, prix fixé par l'hôte
```

L'adhésion annuelle est le point de friction ; le prix n'est plus affiché sur les pages publiques, seulement évoqué au moment de publier.

### F03 — Hôte : acheter un livret d'accueil

```
S05 inscription / souscription
  -> Driing crée le livret en < 24 h
  -> lien + QR code envoyés
  -> l'hôte modifie et partage
```

### F04 — Conciergerie : capter des propriétaires

```
S08 création de fiche
  -> validation
  -> présence dans l'annuaire
  -> demandes de mise en relation
```

## 6. Modèle de données inféré

```
Host            id, prénom, email, mot de passe, adhésion, statut
Listing         id, host_id, titre, photos, destination, prix, description,
                plateformes externes, statut de vérification
BookingRequest  id, listing_id, voyageur, dates, message, statut
Guide           id, host_id, logement, sections, recommandations, QR/lien
Conciergerie    id, nom, zone, services, contact, statut
Lead            id, propriétaire, conciergerie, message, statut
```

Confiance : moyenne. Les entités `Listing`, `Host`, `Guide` et `Conciergerie` sont visibles ; l'existence d'une disponibilité structurée, d'un calendrier ou d'un paiement n'est pas prouvée.

## 7. Comparaison avec LCD V2

| Domaine | Driing | LCD V2 | Lecture |
|---|---|---|---|
| Distribution | Place de marché propre, SEO local | Site direct + widget + iCal + fournisseurs OTA | LCD n'a pas de marketplace ; Driing n'a pas de channel manager |
| Réservation | Demande / appel, pas de moteur temps réel | Moteur `/reserver`, calendrier, Stripe Checkout, contrat, facture | LCD est plus complet sur la transaction |
| Paiement | Aucun paiement sur la plateforme | Stripe, acompte/solde, webhook, factures | LCD gagne |
| Calendrier | Non observé ; pas de sync annoncée | iCal + fournisseurs + planning | LCD gagne |
| Livret voyageur | Produit autonome, payant, créé en 24 h | `/guide/[token]` intégré, gratuit pour le voyageur | LCD a l'intégration ; Driing a le packaging et le service |
| Annuaire conciergeries | Oui, lead gen | Non | Opportunité de visibilité pour LCD |
| Prix | 0 % commission + adhésion | 0 % commission sur direct + abonnement conciergerie | Modèles différents |
| App mobile | Pas d'app trouvée (web app/QR) | PWA | Match nul, tous deux sans natif |
| API / intégration | Non observée | API v1, webhooks, widgets | LCD gagne |
| Ops conciergerie | Aucune | Ménage, EDL, stocks, sinistres, etc. | LCD gagne |

## 8. Ce qu'il faut reprendre, et ce qu'il ne faut pas copier

**À reprendre :**

- Le **comparateur de prix** sur chaque fiche : « ce que vous payez ici vs Airbnb/Booking ». C'est concret, vérifiable et ça vend le direct.
- Le **packaging du livret** : promesse de gain de temps, création assistée, QR code, recommandations locales. LCD a déjà le guide ; il manque la promesse et le service autour.
- L'**annuaire de conciergeries** comme canal de leads : LCD peut s'y inscrire, et reproduire un annuaire local sur son propre site.

**À ne pas copier :**

- L'absence de paiement et de protection : c'est un choix assumé, mais il ne tient pas pour une conciergerie qui encaisse des séjours.
- Le modèle « adhésion + 0 % » : sans volume, il ne finance ni le support ni l'acquisition.
- Le site principalement vitrine : pas de calendrier, pas de channel manager, pas d'API.

## 9. Limites de l'observation

- Aucun compte hôte créé : l'espace connecté, la gestion des demandes et les prix réels de l'adhésion/livret n'ont pas été observés.
- L'adhésion hôte est affichée sur la page anglaise (**49,98 € HT/an par logement**) ; le prix du livret d'accueil n'est pas public.
- Pas d'audit des CGVU, de la protection des données, ni du sérieux de la vérification des annonces.
- Pas de données de volume (nombre d'annonces, de réservations, de villes couvertes).
- Le domaine `.io` est mort ; toute comparaison avec l'ancien site serait spéculative.

## 10. Suite REA / replica

- **Priorité : faible** pour un teardown complet. Driing n'est pas un concurrent produit de LCD.
- **Action utile** : tester l'inscription d'une conciergerie LCD dans l'annuaire (lead gen) et vérifier la qualité des demandes.
- **Recon** : `replica-recon` sur le flux S01→S04 si l'on veut reproduire le comparateur de prix.
- **Entrepreneur** : lire les avis hôtes/voyageurs (App Store absent, Trustpilot à vérifier) avant de reprendre la promesse.
- **Fiche REA proposée** : `R-10 — Driing (benchmark public, pas teardown)`.

## 11. Sources

| # | Source | URL | Date |
|---|---|---|---|
| 1 | Accueil | https://www.driing.co/ | 2026-12-05 |
| 2 | Devenir hôte / inscription | https://www.driing.co/auth/signup | 2026-12-05 |
| 3 | Livret d'accueil | https://www.driing.co/livret-daccueil-digital | 2026-12-05 |
| 4 | Fonctionnalités du livret | https://www.driing.co/fonctionnalites-livret-daccueil | 2026-12-05 |
| 5 | Annuaire conciergeries | https://www.driing.co/trouver-une-conciergerie | 2026-12-05 |
| 6 | Inscription conciergerie | https://www.driing.co/inscription-conciergerie | 2026-12-05 |
| 7 | Recherche logements | https://www.driing.co/location-vacances-sans-commission | 2026-12-05 |
| 8 | Notre histoire | https://www.driing.co/notre-histoire | 2026-12-05 |
| 9 | Version anglaise | https://www.driing.co/en | 2026-12-05 |
| 10 | Ancien domaine | https://driing.io/ | NXDOMAIN 2026-12-05 |
