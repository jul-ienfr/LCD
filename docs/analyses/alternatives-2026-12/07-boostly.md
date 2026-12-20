# 07 — Boostly

```text
Statut : ACTIF — veille publique
Dernière vérification : 2026-12-05
URL observée : https://boostly.co.uk/
Méthode : pages publiques, roadmap, portfolio, App Store ; aucun compte créé
```

## 1. Identité et positionnement

Boostly est une **agence britannique de sites de réservation directe pour locations saisonnières**, fondée par Mark Simpson. La promesse : « arrêtez de travailler pour Airbnb ; reprenez votre business ». Ce n'est **pas un logiciel** : c'est un service clé en main — site WordPress, CRM, marketing, formation, coaching.

- **2 000+ hôtes** revendiqués ;
- **$1 Md+** de réservations générées ;
- **786 avis** (dont des avis Trustpilot et vérifiés) ;
- **garantie 65 % de direct en 12 mois ou remboursement** ;
- 27+ intégrations PMS.

## 2. Modèle économique

| Élément | Ce qui est public | Statut |
|---|---|---|
| Prix | **Non affiché** ; « Book a call » pour un devis | Page d'accueil et tarifs |
| Facturation | Abonnement / projet, montant sur devis | Non public |
| Garantie | **65 % de direct en 12 mois**, sinon remboursement des frais de setup + $1 000 de crédit | Page d'accueil (section 5 des CGU) |
| CRM | Inclus dès l'inscription (accès 24 h) | Page d'accueil |
| Site | Créé par l'équipe, en ligne sous **35 jours** | FAQ |
| Formation | **Boostly Academy** : 48 modules, 80+ heures, accréditée CPD | Page fonctionnalités |
| Coaching | Appels de groupe hebdomadaires, appels 1:1 payants | Roadmap, page « Why Boostly » |
| Communauté | 2 000+ hôtes, groupe Facebook, WhatsApp | Site |

Le modèle est **premium et accompagné** : on vend un résultat (le taux de direct), pas une licence.

## 3. Fonctions et services

### 3.1 Site web

- Site **WordPress** avec templates préconstruits et structure Boostly.
- « Vous possédez votre site » : le CMS et le design restent à l'hôte, l'intégration PMS peut être rebranchée.
- « We host it » : Boostly héberge et maintient.
- Portfolio public de sites réalisés.
- Sites secondaires : pages propriété, guides locaux, bons cadeaux.
- Marketplace de réservation possible avec Boostly Connect.

### 3.2 Intégrations

- **27+ PMS** : Hostaway, Guesty, OwnerRez, Supercontrol, Lodgify, Hostify, Smoobu, Uplisting, Zeevoo, Tokeet, Rentals United, Hospitable, etc.
- Connexion aux canaux, aux données clients, au CRM et aux avis.
- Synchronisation temps réel des annonces, disponibilités et prix.

### 3.3 Marketing et CRM

- **Boostly CRM** : leads, emails, réseaux sociaux.
- **21 agents IA** : contenu, réseaux sociaux, email, communication client.
- **Voice AI** : répond aux appels et demandes, 24/7.
- Email marketing : séquences, modèles, relances des anciens clients.
- Suivi des clients prêts à réserver à nouveau.
- Calculateur de commissions OTA (outil public).

### 3.4 Formation et accompagnement

- **Boostly Academy** : 48 modules, 80+ heures, accréditée CPD.
- Appels de coaching de groupe deux fois par semaine.
- Chef de projet dédié du jour 1 au lancement.
- Communauté privée de 2 000+ hôtes.
- Livres et ressources (page « books »).
- Podcast, YouTube, LinkedIn, newsletter.

### 3.5 Garantie

- « 65 % de direct en 12 mois, ou nous travaillons gratuitement, vous remboursons et Mark ajoute $1 000 ».
- Conditions : clients éligibles « Bookings Booster », période de mesure de 12 mois à partir de la mise en ligne, réclamation sous 30 jours, frais récurrents exclus.

## 4. Roadmap d'onboarding (publique)

| Phase | Semaines | Contenu |
|---|---|---|
| 1. Outils | 1–12 | Site, formulaire d'onboarding, chef de projet, Loom, communauté, CRM + IA |
| 2. Tactiques et formation | 12–16 | CRM, réseaux sociaux, email, mastermind mensuel |
| 3. Templates | 16–52 | Académie, email marketing 101, blast réseaux sociaux, templates |
| 4. Confiance | 16–52 | Livre club, nouveaux tutoriels, niveau « Book Direct » |

## 5. Écrans et fonctions observés

| ID | Écran / zone | Contenu | État |
|---|---|---|---|
| S01 | Accueil | Promesse, calculateur OTA, preuves, FAQ, appel | Public |
| S02 | Fonctionnalités | WordPress, booking engine, PMS, CRM, IA, avis | Public |
| S03 | Pourquoi Boostly | Histoire du fondateur, mouvement Book Direct, communauté | Public |
| S04 | Portfolio | Sites réalisés | Public |
| S05 | Success stories | Études de cas clients | Public |
| S06 | Roadmap | Parcours d'onboarding en 4 phases | Public |
| S07 | Appel | Calendly, formulaire | Public |
| S08 | CRM / espace client | Non observé (compte) | Privé |
| S09 | Académie | Non observée (compte) | Privé |

## 6. Flux d'usage

### F01 — Hôte : rejoindre Boostly

```
S01 calculateur -> S07 appel découverte
  -> devis -> onboarding (formulaire, communauté, WhatsApp)
  -> site créé sous 35 jours -> CRM accessible en 24 h
  -> formation + coaching -> mesure 12 mois -> garantie 65 %
```

### F02 — Hôte : convertir un ancien client

```
CRM -> segment « prêt à réserver »
  -> email / réseau social -> réservation directe
  -> tracking -> relance suivante
```

## 7. Modèle de données inféré

```
Hôte        id, business, PMS, site, CRM, académie
Site        id, hôte_id, template, pages, PMS connecté, statut
CRM         id, hôte_id, contacts, segments, séquences, IA
Client      id, email, séjours, dernier séjour, prêt à réserver
Campagne    id, type (email/social/voice), contenu, résultat
Garantie    id, hôte_id, taux direct mesuré, échéance, réclamation
```

Confiance : faible — le produit est un service, pas une application observable.

## 8. Comparaison avec LCD V2

| Domaine | Boostly | LCD V2 | Lecture |
|---|---|---|---|
| Rôle | Agence site + marketing | OS de conciergerie + ops | Complémentaires |
| Site direct | WordPress créé et hébergé | Site public intégré | Boostly est plus « clé en main » |
| CRM | Oui, avec 21 agents IA | Commercial + inbox | LCD a un CRM de prospection |
| Formation | Académie 80 h | Formation interne, guides | Boostly vend la formation |
| Communauté | 2 000+ hôtes | Non | Manque LCD |
| Garantie résultat | 65 % direct ou remboursé | Aucune | Leçon de positionnement |
| Ops conciergerie | Aucune | Ménage, EDL, stocks, etc. | LCD gagne |
| Conformité FR | Aucune | Factur-X, taxe, police, mandats | LCD gagne |
| Prix | Sur devis, premium | Abonnement conciergerie | Modèles différents |

## 9. Ce qu'il faut reprendre

- **La garantie chiffrée** : « X % de direct ou remboursé » est un argument puissant et vérifiable.
- **Le calculateur de commissions OTA** : outil public, généreux en leads, que LCD peut reproduire en version française.
- **L'académie** : 48 modules, accréditation, communauté ; LCD peut offrir une formation « bien louer en France ».
- **Le chef de projet dédié** : un référent humain du jour 1 au lancement.
- **Le récit fondateur** : « j'étais hôte, j'ai construit ce que j'aurais voulu » — LCD a une histoire similaire à raconter.

## 10. Ce qu'il ne faut pas copier

- Le modèle agence : il ne passe pas l'échelle pour LCD.
- Les 21 agents IA et le Voice AI : gadget tant que la qualité n'est pas prouvée.
- Le WordPress : LCD a déjà son site intégré, plus sûr.
- Le prix sur devis : manque de transparence.

## 11. Limites de l'observation

- Aucun compte créé : CRM, académie, coaching et prix réels non observés.
- Aucun audit des résultats de la garantie (les 65 % sont une promesse, pas une preuve indépendante).
- Le portfolio et les success stories sont des contenus marketing.
- Les prix ne sont pas publics.
- L'app « Boostly » du store n'est pas celle de l'agence (homonymes).

## 12. Suite REA / replica

- **Priorité : moyenne** comme inspiration marketing, faible comme produit.
- **replica-entrepreneur** : lire les avis Trustpilot / Google et les retours de la communauté.
- **Teardown** : inutile ; c'est une agence.
- **Fiche REA proposée** : `R-14 — Boostly (inspiration marketing, pas teardown)`.

## 13. Sources

| # | Source | URL | Date |
|---|---|---|---|
| 1 | Accueil | https://boostly.co.uk/ | 2026-12-05 |
| 2 | Fonctionnalités | https://boostly.co.uk/features/ | 2026-12-05 |
| 3 | Pourquoi Boostly | https://boostly.co.uk/why-boostly/ | 2026-12-05 |
| 4 | Roadmap | https://boostly.co.uk/roadmap/ | 2026-12-05 |
| 5 | Portfolio | https://boostly.co.uk/portfolio/ | 2026-12-05 |
| 6 | Success stories | https://boostly.co.uk/success-stories/ | 2026-12-05 |
| 7 | Conditions de la garantie | https://www.iubenda.com/terms-and-conditions/95731945 | 2026-12-05 |
