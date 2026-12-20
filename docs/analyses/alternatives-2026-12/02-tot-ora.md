# 02 — Tot-Ora

```text
Statut : ACTIF — veille publique + démo publique explorée
Dernière vérification : 2026-12-05
URL observée : https://tot-ora.fr/
Application : https://app.tot-ora.fr/ (démo publique sans inscription)
Ancienne URL : https://www.tot-ora.com/ (NXDOMAIN)
Méthode : pages publiques + démo publique « Chalets des Aravis » (données fictives)
```

## 1. Identité et positionnement

Tot-Ora se présente comme **« le logiciel des locations meublées et saisonnières »**. La promesse : « gérez vos locations sans y passer vos soirées ». Le produit réunit dans un seul outil :

- calendrier centralisé et **channel manager en direct** (Airbnb, Booking.com, Vrbo, Google) ;
- réservation directe avec site et widgets ;
- messages automatiques, contrats signés en ligne ;
- ménage planifié, finances, réglementation, assistant IA.

C'est un **PMS-lite pour propriétaires de 1 à 5 logements**, né en Haute-Savoie. Le nom est une expression savoyarde (« tout de suite »).

**Changement de domaine.** `tot-ora.com` ne résout plus (NXDOMAIN). Le service est sur **`tot-ora.fr`**, avec l'application sur `app.tot-ora.fr`. La fiche du 26/11 pointait donc un domaine mort.

## 2. Modèle économique

| Formule | Prix | Logements inclus | Commission résa directe | Points clés |
|---|---|---|---|---|
| **Starter** | 10,90 €/mois | 1 (maximum) | **2 %** | Calendrier, channel manager, messages, finances, widgets avec mention Tot-Ora |
| **Comfort** | 15,90 €/mois | 1 (maximum) | **1 %** | Widgets personnalisables, automatisations, stats, e-mails à votre image ; logement supplémentaire 6,50 €/mois |
| **Premium** | 48,50 €/mois | 5 (maximum) | **0,5 %** | Site en marque blanche, domaine personnalisé (en développement), widgets sans mention ; logement supplémentaire 4,80 €/mois |

- **0 %** sur les réservations Airbnb, Booking.com et autres plateformes.
- **Commission uniquement sur les réservations directes payées en ligne**, hors taxe de séjour et options.
- **Sans engagement** : montée en gamme immédiate au prorata, baisse au renouvellement.
- Parrainage : **-20 % pendant 3 mois** via un lien de loueur.
- Paiements : **Stripe Connect**. Le voyageur paie sur le compte Stripe de l'hôte ; Tot-Ora ne voit ni ne stocke les données bancaires et prélève sa commission.

## 3. Ce que fait la démo publique (observé)

La démo s'ouvre sans inscription avec un espace fictif « Chalets des Aravis » : 4 logements en Haute-Savoie, réservations, voyageurs, calendrier. Elle est supprimée au bout de 24 h. Toutes les pages ont été parcourues le 2026-12-05.

### 3.1 Navigation réelle

| Section | Pages observées |
|---|---|
| Général | Tableau de bord, Calendrier, Réservations |
| Exploitation | Logements, Voyageurs, Ménage, Messages |
| Vente en direct | Site web, Codes promo, Paiements |
| Gestion | Finances et dépenses, Documents, Réglementation, Assistant |
| Paramètres | Organisation, Équipe, Abonnement, Journal d'activité |

### 3.2 Tableau de bord

- Recettes du mois, taux d'occupation, nuits vendues, prix moyen par nuit.
- Arrivées et départs du jour, séjours en cours, prochaines arrivées.
- Demandes de réservation en attente (« 2 demandes à traiter »).
- Ménage du jour, dont tâches non assignées.
- Checklist de démarrage : organisation, informations légales, collaborateur, premier logement.

### 3.3 Calendrier

- Vues jour / semaine / mois / planning ; sélecteur de logement.
- Une couleur par provenance : **Tot-Ora Direct, Airbnb, Booking.com, Abritel/Vrbo, Manuelle, Bloqué**.
- Réservations en pointillés = en attente.
- **Glisser-déposer** d'une réservation pour la déplacer ; clic sur un jour libre pour réserver.
- Blocage de dates via l'écran de tarification.

### 3.4 Réservations

- Liste avec référence (`STY-…`), voyageur, logement, dates et nombre de nuits, provenance, statut, total.
- Statuts : en attente, confirmée, en cours, terminée, annulée, refusée.
- Création de réservation manuelle.

### 3.5 Logements

- Cartes par logement : type, ville, capacité, chambres, prix/nuit.
- Onglets actifs / archivés.
- **Import depuis Airbnb** : « collez le lien de votre annonce Airbnb : description, équipements, règlement et photos sont repris en quelques secondes ».

### 3.6 Voyageurs

- Fiches clients : nom, e-mail, téléphone, date de création.
- Note « données personnelles protégées (RGPD) ».
- Historique et notes internes.

### 3.7 Ménage

- **Une tâche est créée à chaque départ**, y compris pour les séjours importés d'Airbnb ou Booking.
- Vue 7 / 14 / 30 jours.
- Heure de début (ex. 10:00), contrainte « à terminer avant 16:00 » quand une arrivée a lieu le jour même.
- Assignation à un membre ou à un « prestataire sans compte ».
- Checklist `0/8` par tâche.

### 3.8 Messages automatiques

Modèles fournis :

| Modèle | Déclencheur | Détail |
|---|---|---|
| Confirmation de réservation | Dès la confirmation | Objet avec `{{logement.nom}}` ; canal Tot-Ora Direct / Manuelle |
| Informations d'arrivée | J-2 à 10:00 | Objet avec date d'arrivée |
| Rappel du départ | J-1 à 18:00 | Objet « Votre départ demain » |
| Merci et avis | J+1 à 11:00 | Objet « Merci pour votre séjour » |

- Dupliquer, mettre en pause, supprimer.
- Envoi **en votre nom**, avec documents en pièce jointe.
- E-mails à votre image : logo, couleur, signature, aperçu.
- Heure d'envoi globale paramétrable ; heure de chaque message réglable.

### 3.9 Site web et widgets

- Site de réservation à votre nom, **sous-domaine `.site.tot-ora.fr`**, domaine personnalisé en Premium.
- 4 apparences : Classique, Bord de mer, Campagne, Montagne.
- Pages : Accueil, Nos logements, Contact, Conditions de location, Mentions légales.
- Référencement : titre et description SEO, coordonnées, Instagram/Facebook.
- **Widgets** à coller sur un site existant.
- Publication en un interrupteur.

### 3.10 Codes promo

- Code, remise (% sur l'hébergement), logements concernés, conditions (ex. 3 nuits min.), nombre d'utilisations, état.

### 3.11 Paiements

- **Stripe Connect** : « vous êtes le vendeur des séjours », les fonds arrivent sur le compte de l'hôte.
- Tot-Ora ne stocke aucune donnée bancaire.
- Litiges et remboursements gérés depuis Tot-Ora ou Stripe.
- Caution **préautorisée** sur la carte du voyageur, puis libérée ou encaissée en partie, **sans jamais être comptée comme recette**.

### 3.12 Finances et dépenses

- Recettes, occupation, prix moyen par nuit, prix par nuit disponible, dépenses, résultat estimé.
- Encaissé en ligne, commissions Tot-Ora, frais Stripe, **taxe de séjour collectée à reverser**.
- Filtres : ce mois, mois dernier, cette année, année dernière, 12 derniers mois, dates personnalisées ; par logement.
- Tableau mensuel et graphique.
- **Exports** : synthèse PDF, séjours CSV, paiements CSV, dépenses CSV.
- Dépenses par logement.

### 3.13 Documents

- Types : contrat de location, justificatif de dépense, facture, état des lieux, autre.
- **Modèles de contrat** : contrat de location saisonnière modifiable.
- **Contrat signé en ligne** : généré depuis le modèle, signé par le voyageur avec un code reçu par e-mail, preuve conservée.

### 3.14 Réglementation

- Fiches rédigées « à partir des sources officielles et datées ».
- Thèmes : déclaration et enregistrement, résidence principale, fiscalité, taxe de séjour, performance énergétique, contrat et information du locataire, copropriété et urbanisme, autre.
- Chaque fiche affiche les sources consultées et la date de relecture.
- Avertissement : « ne remplacent pas un conseil juridique ou fiscal ».
- Exemples observés : contrat et état descriptif ; déclaration du meublé et numéro d'enregistrement (obligatoire au plus tard le 20 mai 2026) ; DPE des meublés.

### 3.15 Assistant

- Questions sur la réglementation ou sur l'activité.
- Réponses **uniquement fondées sur les fiches validées par Tot-Ora et sur vos données**, lues sans modification.
- Inclus en Premium, absent de la démo.
- Avertissement : réponses pouvant contenir des erreurs, à vérifier dans Finances et Réglementation.

### 3.16 Équipe et organisation

- Rôles : propriétaire, gestionnaire, comptable, agent de ménage ; « chacun ne voit que ce qui le concerne ».
- Droits appliqués côté serveur.
- Organisation : nom affiché, raison sociale, SIRET, TVA intracommunautaire, e-mails de facturation et de contact.
- Journal d'activité : historique des modifications sensibles, non modifiable (`site.create`, `expense.create`, `reservation.create`, `guest.create`…).
- Double authentification disponible (FAQ).

### 3.17 Tarification

- Saisons, week-ends, prix à la semaine, codes promo (démo).
- Channel manager : « prix, dates, durées minimales partent en temps réel, avec une règle par plateforme (par exemple +2 % sur Airbnb) ».
- « Les chevauchements sont signalés, jamais écrasés. »

## 4. Flux d'usage

### F01 — Nouveau propriétaire : de l'inscription au premier séjour

```
signup -> organisation -> infos légales -> logement -> import Airbnb
  -> connexion Airbnb/Booking (channel manager)
  -> tarifs + saisons -> site publié -> première réservation
```

### F02 — Réservation directe

```
site / widget -> choix dates -> prix + frais + taxe
  -> paiement Stripe -> confirmation -> email auto
  -> tâche ménage créée -> contrat signé -> séjour -> avis
```

### F03 — Réservation OTA

```
Airbnb/Booking -> channel manager -> réservation dans Tot-Ora
  -> blocage des dates sur les autres canaux -> email auto -> ménage
```

### F04 — Ménage

```
départ -> tâche auto -> assignation (membre ou prestataire sans compte)
  -> checklist -> photos -> clôture
```

### F05 — Fin de mois

```
finances -> dépenses -> taxe de séjour -> exports CSV/PDF
  -> comptable / déclarations
```

## 5. Modèle de données inféré

```
Organisation   id, nom, raison sociale, SIRET, TVA, emails, plan
Membre         id, organisation_id, rôle (propriétaire/gestionnaire/comptable/ménage), 2FA
Logement       id, organisation_id, nom, type, ville, capacité, chambres, prix/nuit, photos
Calendrier     logement_id, date, statut, provenance, réservation_id
Réservation    id, réf, logement_id, voyageur_id, dates, nuits, provenance, statut, total
Voyageur       id, nom, email, téléphone, notes
TâcheMénage    id, logement_id, réservation_id, date, heure, assigné, checklist, statut
MessageAuto    id, déclencheur, délai, heure, objet, corps, canaux, actif
Site           id, sous-domaine, apparence, pages, SEO, publié
CodePromo      id, code, remise, logements, conditions, utilisations
Paiement       id, réservation_id, stripe_id, montant, statut, commission
Dépense        id, logement_id, date, catégorie, montant, justificatif
Document       id, type, réservation/logement/dépense, fichier
Contrat        id, modèle, réservation_id, signé_le, preuve
Journal        id, date, action, objet, acteur
```

Confiance : **haute** pour les entités visibles dans la démo ; moyenne pour les champs non affichés (TVA, remises, détails Stripe).

## 6. Comparaison avec LCD V2

| Domaine | Tot-Ora | LCD V2 | Lecture |
|---|---|---|---|
| Cible | Propriétaires 1–5 logements | Conciergeries et multi-logements | Segments différents |
| Channel manager | **Direct** Airbnb/Booking/Vrbo/Google, prix + dates + min-stay, règle par plateforme | Fournisseurs certifiés (Beds24/Channex/Smoobu/Hostport/Nobeds) + iCal | Tot-Ora est plus simple à brancher ; LCD est plus puissant à volume |
| Calendrier | Centralisé, glisser-déposer, couleurs par canal | Planning + canaux + iCal | Proche |
| Site direct | Site + widgets + domaine (Premium) | Site public, widget, thèmes, 6 langues | LCD a plus de langues ; Tot-Ora a le wizard 4 apparences |
| Paiement | Stripe Connect, caution préautorisée | Stripe Checkout, acompte/solde, webhook | LCD a l'échéancier ; Tot-Ora a la caution native |
| Emails | 4 modèles + personnalisation | Messages auto J-7/J-1/arrivée/départ/J+1, brouillon validé | LCD a plus de points de contact ; Tot-Ora a la simplicité |
| Ménage | Tâche auto par départ, checklist, prestataire sans compte | Ménage, dispatch, EDL, photos, stocks | LCD a beaucoup plus profond |
| Finances | Recettes, dépenses, taxe, exports CSV/PDF | Compta, Factur-X, FEC, TVA, rapprochement | LCD gagne |
| Réglementation | Fiches datées + assistant IA grounded | Guides, contrats, police, taxe de séjour | LCD est plus opérationnel ; Tot-Ora est plus pédagogique |
| Contrats | Modèle + signature en ligne avec code | Contrats, questionnaires, mandats | Match nul |
| Multi-utilisateurs | 4 rôles | Rôles + RLS + multi-entités | LCD gagne |
| App mobile | Pas d'app | PWA | Match nul |
| API | Non observée | API v1, webhooks | LCD gagne |
| Prix | 10,90–48,50 €/mois + 0,5–2 % | Abonnement conciergerie + commissions | Tot-Ora est moins cher pour un petit hôte |

## 7. Ce qu'il faut reprendre

- **L'import Airbnb en un lien** : c'est le meilleur onboarding observé ; LCD doit pouvoir importer une annonce existante sans double saisie.
- **La création automatique de la tâche ménage à chaque départ**, y compris pour les séjours OTA, avec « à finir avant l'arrivée ».
- **La caution préautorisée** native dans le tunnel Stripe.
- **Les 4 apparences de site** + widgets : simple, lisible, suffisant pour un petit hôte.
- **Les fiches réglementaires datées et sourcées** : LCD a déjà les sources ; il manque le format « fiche lisible ».
- **Le journal d'activité non modifiable** : LCD l'a déjà ; Tot-Ora le rend visible et rassurant.
- **Le pricing par plateforme** (+2 % sur Airbnb) : LCD peut l'exposer comme règle par canal.

## 8. Ce qu'il ne faut pas copier

- Le plafond de 1 logement sur Starter/Comfort : LCD vend du multi-logements.
- La commission sur le direct (0,5–2 %) : elle finance le produit mais pénalise le direct ; LCD facture autrement.
- Le site sous-domaine `.site.tot-ora.fr` : dépendance au fournisseur.
- L'absence d'API et d'app : ce sont des manques, pas des choix à imiter.

## 9. Limites de l'observation

- Démo publique uniquement : les écrans payants (Assistant, domaine personnalisé, widgets sans mention) n'ont pas été utilisés en conditions réelles.
- Aucune connexion OTA réelle testée : le channel manager direct n'est pas prouvé (pas de clé Airbnb/Booking).
- Aucun paiement réel : Stripe Connect, caution et remboursements sont documentés, pas exécutés.
- Pas d'audit des CGU, des tarifs annuels, du support, ni de la qualité des emails.
- Pas de données de volume (nombre de clients, ancienneté).
- Le prix « en cours de développement » du domaine Premium n'est pas disponible.

## 10. Suite REA / replica

- **Priorité : haute** comme benchmark produit (petit hôte).
- **replica-recon** : cartographier S01–S20 et le flux F01 ; le niveau de détail de la démo le permet sans compte.
- **replica-entrepreneur** : lire les avis (App Store absent, Trustpilot à vérifier, avis sur les groupes Facebook de loueurs) avant de reprendre l'import Airbnb.
- **Teardown lab** : `R-11 — Tot-Ora (PMS-lite, benchmark public)`, sans compte payant ; la démo suffit pour le comportement.
- **Spec maison** : « import d'annonce depuis Airbnb » et « caution préautorisée » sont les deux specs à chiffrer en premier.

## 11. Sources

| # | Source | URL | Date |
|---|---|---|---|
| 1 | Site marketing | https://tot-ora.fr/ | 2026-12-05 |
| 2 | Tarifs | https://tot-ora.fr/#tarifs | 2026-12-05 |
| 3 | Démo (ouverture) | https://app.tot-ora.fr/demo | 2026-12-05 |
| 4 | Démo — tableau de bord | https://app.tot-ora.fr/dashboard | 2026-12-05 |
| 5 | Démo — calendrier | https://app.tot-ora.fr/calendar | 2026-12-05 |
| 6 | Démo — réservations | https://app.tot-ora.fr/reservations | 2026-12-05 |
| 7 | Démo — logements | https://app.tot-ora.fr/properties | 2026-12-05 |
| 8 | Démo — voyageurs | https://app.tot-ora.fr/guests | 2026-12-05 |
| 9 | Démo — ménage | https://app.tot-ora.fr/cleaning | 2026-12-05 |
| 10 | Démo — messages | https://app.tot-ora.fr/automations | 2026-12-05 |
| 11 | Démo — site web | https://app.tot-ora.fr/site | 2026-12-05 |
| 12 | Démo — codes promo | https://app.tot-ora.fr/promo-codes | 2026-12-05 |
| 13 | Démo — paiements | https://app.tot-ora.fr/settings/payments | 2026-12-05 |
| 14 | Démo — finances | https://app.tot-ora.fr/finances | 2026-12-05 |
| 15 | Démo — documents | https://app.tot-ora.fr/documents | 2026-12-05 |
| 16 | Démo — réglementation | https://app.tot-ora.fr/regulation | 2026-12-05 |
| 17 | Démo — assistant | https://app.tot-ora.fr/assistant | 2026-12-05 |
| 18 | Démo — organisation | https://app.tot-ora.fr/settings/organization | 2026-12-05 |
| 19 | Démo — équipe | https://app.tot-ora.fr/team | 2026-12-05 |
| 20 | Démo — abonnement | https://app.tot-ora.fr/settings/billing | 2026-12-05 |
| 21 | Démo — journal | https://app.tot-ora.fr/activity | 2026-12-05 |
| 22 | Ancien domaine | https://www.tot-ora.com/ | NXDOMAIN 2026-12-05 |
