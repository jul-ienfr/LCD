# 04 — Localoge

```text
Statut : ACTIF — veille publique + App Store + pages pro
Dernière vérification : 2026-12-05
URL observée : https://localoge.com/
Application : iOS (id6782317086) et Android (com.agkgcreations.localoge)
Méthode : pages publiques + App Store + page pro ; aucun compte créé
```

## 1. Identité et positionnement

Localoge est une **application française de location de vacances et de courte durée**, lancée en 2026. La promesse : « la location saisonnière, simple et sans mauvaise surprise ». Positionnement anti-frais cachés :

- **commission hôte de 3 %** (contre ~15 % ailleurs) ;
- **frais voyageur de 3 %**, affichés avant paiement ;
- **prix tout compris**, taxe de séjour incluse ;
- **paiement sécurisé par Stripe** ;
- **identité vérifiée** des hôtes et des voyageurs ;
- **taxe de séjour automatique** calculée par commune et reversée.

Le service revendique 24 logements à Agde, 14 à Courseulles-sur-Mer, 9 au Barcarès, etc. — un volume encore jeune, concentré sur le littoral et quelques villes.

## 2. Modèle économique

| Élément | Valeur | Source |
|---|---|---|
| Commission hôte | **3 %** sur le loyer | Accueil, page hôte, FAQ |
| Frais voyageur | **3 %** de frais de service | Page hôte, FAQ |
| Publication | **Gratuite**, sans abonnement | Page hôte |
| Paiement | **Stripe** ; loyer prélevé à la confirmation, versé à l'hôte **après l'arrivée** | Page hôte, FAQ |
| Dépôt de garantie | Réglé **directement entre voyageur et hôte**, Localoge ne le détient pas | Page hôte, FAQ |
| Taxe de séjour | Calculée au barème de la commune, collectée et reversée | Accueil, FAQ |
| Annulation | Conditions affichées avant réservation, « annulation flexible » | Accueil |
| Restaurateurs / commerces | Référencement gratuit, sans commission | Page pro |

Le modèle est **le moins cher du panel** pour l'hôte (3 %) et le voyageur (3 %), avec un encaissement intermédié par Stripe et un dépôt de garantie hors plateforme.

## 3. Fonctions côté voyageur

- Recherche par destination, dates, voyageurs.
- Pages locales par ville (`/location-vacances/agde`, etc.) et par région.
- Fiches logement : photos, description, équipements, prix tout compris, avis, favoris.
- **Badge « annonce vérifiée »** pour les logements dont l'hôte a apporté la preuve.
- **Visites vidéo** de certains logements.
- Filtres : piscine, vue mer, bord de mer, animaux, parking, borne de recharge, climatisation, accès PMR.
- Messagerie directe avec l'hôte avant et pendant le séjour.
- Paiement par carte (Stripe) ; dépôt de garantie réglé avec l'hôte.
- Avis après séjour, signalement et blocage.
- Application iOS/Android (4,64/5, 22 notes) ; 5 langues (FR, EN, DE, ES, IT) + NL, PT, ZH en cours.
- Favoris, partage, carte.

## 4. Fonctions côté hôte

- **Publication gratuite** en quelques minutes : photos, équipements, prix, calendrier.
- **Synchronisation iCal** avec Airbnb, Booking, SuperHote, Lodgify, Elloha, Abritel, Vrbo, Gîtes de France, etc.
- **Relecture juste avant la réservation** : calendriers relus toutes les 3 h, à l'ouverture du calendrier, et **juste avant de confirmer** si la dernière lecture a plus d'une minute.
- **Verrou anti double réservation** : « une même nuit ne peut pas exister deux fois pour un logement ; notre base de données refuse la seconde écriture ».
- Tarifs fixés par l'hôte ; les tarifs ne se synchronisent pas par iCal (limite du standard, expliquée).
- **Dépôt de garantie** géré directement avec le voyageur.
- **Co-hôtes** : plusieurs logements, plusieurs gestionnaires.
- Messagerie directe.
- Suivi des réservations et des versements depuis l'app.
- **Communauté d'hôtes** pour partager des conseils.
- **Espace professionnels** : référencement des restaurants, commerces et activités sur les fiches des logements, sans commission ; revendication de fiche par SIRET ; photos et vidéo.
- **Conciergeries partenaires** : annuaire (`/partenaires`), profils, logements gérés, commissions, services.

## 5. Écrans et fonctions observés

| ID | Écran / zone | Contenu | État |
|---|---|---|---|
| S01 | Accueil | Recherche, destinations, logements, hôtes, FAQ | Public |
| S02 | Recherche / destinations | Villes, régions, filtres | Public |
| S03 | Fiche logement | Photos, équipements, prix, avis, réservation | Public |
| S04 | Réservation / paiement | Dates, prix tout compris, Stripe, dépôt | Public (compte) |
| S05 | Devenir hôte | Promesse 3 %, avantages, FAQ, formulaire | Public |
| S06 | Synchronisation calendrier | iCal entrant/sortant, outils compatibles, verrou anti double résa | Public |
| S07 | Espace pro | Fiche commerce, revendication SIRET, photos/vidéo | Public (compte) |
| S08 | Partenaires / conciergeries | Annuaire, profils, services | Public |
| S09 | Blog | Guides destinations, alternatives à Airbnb | Public |
| S10 | App mobile | Réservations, messages, favoris, gestion hôte | App Store / Play |

## 6. Flux d'usage

### F01 — Hôte : publier et synchroniser

```
S05 formulaire -> vérification d'identité
  -> création de l'annonce (photos, équipements, prix, calendrier)
  -> relecture par l'équipe
  -> S06 iCal entrant (Airbnb/Booking/SuperHote/Lodgify/Elloha)
  -> iCal sortant vers les autres outils
  -> publication
```

### F02 — Voyageur : réserver

```
S01/S02 recherche -> S03 fiche + prix tout compris
  -> S04 dates + voyageurs -> paiement Stripe
  -> confirmation -> messagerie -> séjour -> avis
```

### F03 — Hôte : être payé

```
réservation confirmée -> paiement du loyer
  -> versement après l'arrivée du voyageur
  -> dépôt de garantie réglé directement
```

### F04 — Commerce local : se référencer

```
S07 création de compte -> fiche (activité, adresse, photos, carte)
  -> validation -> apparition sur la page ville
  -> réservation chez le commerçant, pas de commission
```

## 7. Modèle de données inféré

```
Hôte          id, identité vérifiée, Stripe, logements, co-hôtes
Logement      id, hôte_id, titre, photos, ville, équipements, prix, statut, badge vérifié
Calendrier    logement_id, dates, source iCal, verrou anti double résa
Réservation   id, logement_id, voyageur, dates, montant, frais, taxe, statut
Paiement      id, réservation_id, stripe_id, loyer, frais, taxe, versement
Voyageur      id, identité vérifiée, avis, favoris
Avis          id, réservation_id, note, texte
Commerce      id, nom, activité, adresse, photos, carte, SIRET, statut
Conciergerie  id, nom, zone, services, commission, logements gérés
```

Confiance : moyenne à haute pour les entités visibles ; faible pour les champs internes (vérification, scoring).

## 8. Comparaison avec LCD V2

| Domaine | Localoge | LCD V2 | Lecture |
|---|---|---|---|
| Rôle | Place de marché | OS de conciergerie + site direct | Complémentaires |
| Commission | 3 % + 3 % | 0 % sur direct, abonnement | Localoge est le moins cher du panel |
| Distribution | Marketplace propre + iCal | iCal + fournisseurs certifiés + site direct | Localoge apporte des voyageurs |
| Calendrier | iCal, verrou anti double résa | iCal + fournisseurs + planning + buffer | Localoge a une idée forte : le verrou en base |
| Paiement | Stripe, versement après arrivée | Stripe Checkout, échéancier, caution | Localoge est plus simple ; LCD plus complet |
| Taxe de séjour | Automatique, par commune | Gérée, barèmes, reversement | Match nul |
| Dépôt de garantie | Direct entre les parties | Caution suivie, pas débitée | LCD plus sûr |
| App mobile | Oui | PWA | Localoge gagne |
| Ops conciergerie | Aucune | Ménage, EDL, stocks, sinistres, etc. | LCD gagne |
| Conciergeries | Annuaire de partenaires | Non | Opportunité de visibilité |
| Commerces locaux | Référencement gratuit | Non | Idée de contenu local |
| Langues | 5 + 3 en cours | 6 | Comparable |

## 9. Ce qu'il faut reprendre

- **Le verrou anti double réservation en base** : « une même nuit ne peut pas exister deux fois ». LCD a déjà des contraintes ; il faut le rendre visible et le prouver.
- **La relecture juste avant confirmation** : un contrôle à la dernière seconde, pas seulement un cron horaire. C'est un pattern simple et rassurant.
- **Le prix tout compris, taxe incluse** : lisible pour le voyageur ; LCD doit afficher le total avant paiement.
- **Le référencement des commerces locaux** : contenu utile pour les voyageurs et les hôtes, sans commission.
- **L'annuaire de conciergeries** : LCD peut s'y inscrire, et reproduire un annuaire local.

## 10. Ce qu'il ne faut pas copier

- Le dépôt de garantie hors plateforme : risqué pour l'hôte et le voyageur.
- La commission 3 % + 3 % : elle ne finance pas l'ops ; LCD ne peut pas la porter.
- Le volume encore faible : ne pas surestimer le trafic.
- Le badge « annonce vérifiée » sans audit : rester factuel.

## 11. Limites de l'observation

- Aucun compte créé : l'espace hôte, les versements et la messagerie ne sont pas observés.
- Pas de test de réservation ni de paiement réel.
- Pas d'audit des CGU, de la vérification d'identité, ni du volume réel de réservations.
- Les chiffres de logements par ville sont des revendications de la plateforme.
- L'application n'a pas été installée ; la fiche App Store a été lue.

## 12. Suite REA / replica

- **Priorité : moyenne** comme canal, faible comme produit.
- **Action court terme** : tester la publication d'un logement pilote et mesurer les demandes sur 90 jours.
- **replica-entrepreneur** : lire les 22 avis App Store et les avis Play Store avant de reprendre la promesse.
- **Teardown** : inutile ; Localoge est une marketplace.
- **Fiche REA proposée** : `R-13 — Localoge (canal, pas teardown)`.

## 13. Sources

| # | Source | URL | Date |
|---|---|---|---|
| 1 | Accueil | https://localoge.com/ | 2026-12-05 |
| 2 | Devenir hôte | https://localoge.com/devenir-hote | 2026-12-05 |
| 3 | Synchronisation calendrier | https://localoge.com/synchronisation-calendrier | 2026-12-05 |
| 4 | Location vacances | https://localoge.com/location-vacances | 2026-12-05 |
| 5 | Espace professionnels | https://localoge.com/pro | 2026-12-05 |
| 6 | App Store | https://apps.apple.com/fr/app/localoge-locations-vacances/id6782317086 | 2026-12-05 |
| 7 | Google Play | https://play.google.com/store/apps/details?id=com.agkgcreations.localoge | 2026-12-05 |
| 8 | CGU | https://localoge.com/legal/cgu.html | 2026-12-05 |
