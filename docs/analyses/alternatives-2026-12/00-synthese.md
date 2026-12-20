# Alternatives 2026-12 — analyse exhaustive vs LCD V2

```text
Statut : ACTIF — veille publique, analyse produit
Propriétaire : fondateur
Dernière vérification : 2026-12-05
Méthode : replica-recon (sources publiques) + discipline REA (§S10, clean-room)
Périmètre : les 8 cibles de docs/analyses/ALTERNATIVES-RESERVATION-DIRECTE-2026-11.md
Remplace / remplacé par : complète le screening du 2026-11-26 ; ne remplace pas les fiches R-01..R-09
```

## 0. Ce que ce document est, et ce qu'il n'est pas

C'est un **inventaire exhaustif des fonctions rendues publiques** par huit services, avec leur modèle économique, leurs flux d'usage, leurs limites et leur écart à LCD V2.

Ce n'est pas un teardown REA : aucun compte n'a été créé, aucun essai payant n'a été lancé, aucun code, bundle JavaScript ou appel réseau privé n'a été inspecté. La démo publique de Tot-Ora a été utilisée avec ses données fictives, sans inscription. Les fonctions visibles seulement après connexion, les tarifs négociés et les backends OTA ne sont donc pas couverts — chaque fiche le dit dans ses limites.

**Outils.** Le skill `replica-recon` du dépôt a fourni la structure (sources, boucle centrale, écrans, flux, modèle de données inféré, matrice de fonctionnalités). La discipline REA du dépôt (§S10, R-12) a fourni les règles : sources publiques, preuves datées, limites explicites, zéro copie. La CLI `rea-agents` n'a pas été exécutée : elle exige Node ≥ 24.22.1 (la machine a 24.13.0) et le runbook impose une VM lab isolée ; l'installer sur le poste de production aurait violé le setup prévu.

## 1. Les trois familles, à ne pas confondre

| Famille | Acteurs | Ce qu'ils vendent | Leur rôle pour LCD |
|---|---|---|---|
| **Place de marché / distribution** | GreenGo, Localoge, Driing | Des voyageurs aux hôtes, contre commission, adhésion ou lead | Canaux d'acquisition, pas des logiciels à cloner |
| **Logiciel de gestion** | Tot-Ora, Lodgify, Amenitiz | Un abonnement pour gérer réservations, canaux, site, paiements | Benchmarks produit, concurrents indirects |
| **Agence / service** | Boostly | Un site direct + marketing + formation, clé en main | Inspiration de positionnement, pas une plateforme |

Cette distinction est le constat le plus important : **seuls Tot-Ora, Lodgify et Amenitiz sont des comparables produit**. GreenGo et Localoge sont des canaux de distribution que LCD peut utiliser ; Driing est un hybride place de marché + livret d'accueil + annuaire de conciergeries ; Boostly est une agence.

## 2. Tableau de référence des huit cibles

| Cible | URL vivante (2026-12-05) | Modèle | Cible | Prix public | État |
|---|---|---|---|---|---|
| Driing | `driing.co` (le `.io` ne résout plus) | 0 % commission + adhésion hôte ; livret payant ; annuaire | Hôtes indépendants, voyageurs France | Adhésion **49,98 € HT/an/logement** (page EN) ; livret sur abonnement, prix non public | Actif, petit |
| Tot-Ora | `tot-ora.fr` (le `.com` ne résout plus) | Abonnement + commission sur résa directe | Propriétaires 1–5 logements | 10,90 / 15,90 / 48,50 €/mois + 2 / 1 / 0,5 % sur direct | Actif, jeune |
| GreenGo | `greengo.voyage` | Commission hôte 14 % TTC, 0 abonnement | Voyageurs éco-responsables, hôtes sélectionnés | Gratuit pour l'hôte, 14 % par réservation | Actif, 34 000 logements |
| Localoge | `localoge.com` | Commission hôte 3 % + frais voyageur 3 % | Voyageurs France, hôtes et conciergeries | Gratuit, 3 % + 3 % | Actif, jeune (2026) |
| Locadirect | non identifié | — | — | — | Introuvable ; `locadirect.fr` = loueur d'échafaudages |
| Lodgify | `lodgify.com` | Abonnement, 0 % commission résa, 1 % paiement | Hôtes et gestionnaires 1–50+ | Dès 12 €/mois ; Basic / Starter / Professional / Ultimate | Actif, référence |
| Boostly | `boostly.co.uk` | Site + marketing clé en main, prix sur appel | Hôtes UK/international | Non public ; garantie 65 % direct ou remboursé | Actif, 2 000+ hôtes |
| Amenitiz | `amenitiz.com` | Abonnement + modules + commissions paiement | Hôtels indépendants 3–30 chambres | Devis ; modules (PriceAdvisor 6 €/chambre/mois, etc.) | Actif, 15 000+ hôtels |

## 3. Douze constats qui structurent la décision

1. **La liste de novembre mélangeait des catégories.** Comparer GreenGo (OTA) à LCD (OS de conciergerie) sur les mêmes cases produit mène à des conclusions fausses. La bonne question n'est pas « qui fait mieux ? » mais « qui fait quoi, et qu'est-ce que LCD doit emprunter à chaque famille ? ».
2. **Deux domaines de la liste sont morts.** `driing.io` et `tot-ora.com` ne résolvent plus (NXDOMAIN au 2026-12-05). Les services existent sur `driing.co` et `tot-ora.fr`. Toute veille qui garde les anciennes URL produit des fiches fantômes.
3. **Locadirect n'est pas identifiable.** Les domaines candidats ne pointent pas vers un service de location saisonnière ; `locadirect.fr` est un loueur d'échafaudages du BTP. Sans capture plus nette, cette ligne doit être retirée de la liste active.
4. **Le marché se re-segmente.** Les OTA ajoutent des outils hôtes (GreenGo : iCal + channel managers ; Localoge : iCal + app + co-hôtes) ; les PMS ajoutent la réservation directe (Tot-Ora, Lodgify, Amenitiz) ; les agences vendent un résultat (Boostly). LCD est déjà dans la troisième case, avec l'ops en plus.
5. **Le prix plancher a baissé.** Tot-Ora prouve qu'un petit hôte peut avoir channel manager direct + site + Stripe + emails + ménage + finances pour 15,90 €/mois. Lodgify reste à partir de 12 €/mois. La bataille n'est plus « avoir un PMS », mais « avoir la meilleure ops et la meilleure acquisition ».
6. **Ce qu'ils font tous mieux que LCD : le time-to-value.** Inscription en minutes, import Airbnb, onboarding assisté, support humain, app native, promesse marketing claire. LCD a la profondeur, pas encore la porte d'entrée.
7. **Ce que LCD fait mieux : l'ops réelle de conciergerie.** Ménage, EDL, stocks, objets trouvés, sinistres, prestataires, police, taxe de séjour, factures, mandats, multi-entités, RLS, auto-hébergement. Aucun des huit ne couvre cela sérieusement.
8. **Le vrai écart de distribution reste la connexion OTA certifiée.** Lodgify et Amenitiz l'ont en direct ; Tot-Ora l'a en direct sur Airbnb/Booking ; GreenGo/Localoge sont des canaux de plus ; LCD passe par Beds24/Channex/Smoobu/Hostport/Nobeds. Ce n'est pas un détail : c'est ce qui limite la vente au-delà de 10–20 lots.
9. **Le vrai écart d'expérience reste le mobile natif.** GreenGo, Localoge, Amenitiz et Lodgify ont une app ; Tot-Ora et Driing non ; LCD a une PWA. Pour des propriétaires et des prestataires sur le terrain, l'app reste un argument.
10. **Le paiement à la réservation est devenu un standard.** Tot-Ora (Stripe), Amenitiz (AmenitizPay), Lodgify (passerelle + 1 %), Localoge (Stripe), GreenGo (encaissement) : tous encaissent. LCD a désormais Stripe Checkout sur `/reserver/[ref]/checkout`, mais l'expérience complète (acompte, solde, caution, remboursement) reste à corder.
11. **L'IA de messagerie est en train de se commoditiser.** Amenitiz (Ami), Lodgify (AI inbox / AI Co-Host), Tot-Ora (assistant réglementation) en font un argument. LCD a déjà un assistant ; le différencier par la **réglementation française sourcée** et les **données de l'opération**, pas par un chatbot générique.
12. **Boostly est la meilleure leçon de positionnement.** « 65 % de direct ou remboursé », calculateur de commissions, académie, communauté, preuve par l'usage. LCD vend une opération, pas un logiciel : il lui manque une promesse aussi lisible, pas un site WordPress.

## 4. Matrice de décision : partenaire, benchmark, inspiration, ignorer

| Cible | Décision | Pourquoi | Action concrète |
|---|---|---|---|
| GreenGo | **Partenaire / canal** | 34 000 logements, 14 % TTC, iCal + channel managers, clientèle éco-responsable | Tester l'inscription d'un logement pilote ; vérifier l'export iCal et le channel manager ; mesurer le coût d'acquisition réel |
| Localoge | **Partenaire / canal** | 3 % + 3 %, Stripe, iCal, app, jeune et donc ouvert | Tester 1 logement ; vérifier la qualité des leads et le délai de versement |
| Driing | **Veille / inspiration** | 0 % commission, comparateur de prix, livret d'accueil | Reprendre l'idée du comparatif de prix sur le site LCD ; ne pas dépendre de son absence d'API |
| Tot-Ora | **Benchmark produit** | Le plus proche d'un petit hôte : channel manager + site + Stripe + ménage + finances à 15,90 € | Auditer l'UX d'onboarding, l'import Airbnb, les automations, le pricing ; ne pas copier son périmètre 1–5 lots |
| Lodgify | **Benchmark produit** | Référence channel manager + site + inbox + pricing ; analyse 487 lignes déjà disponible | Relire `LODGIFY-VS-LCD-2026-11.md` ; combler les 5 écarts déjà identifiés |
| Boostly | **Inspiration marketing** | Garantie 65 % direct, calculateur, académie, communauté | Tester une promesse chiffrée et un calculateur « ce que vous coûte l'OTA » sur la landing LCD |
| Amenitiz | **Benchmark ciblé** | Paiements, POS, messagerie IA, conformité, onboarding 30 jours | Emprunter le modèle de paiement et l'AI grounded ; ne pas ajouter un POS hôtel au cœur |
| Locadirect | **Retirer de la liste** | Aucun service identifiable ; domaine = échafaudages | Demander la capture d'origine ou retirer la ligne |

## 5. Recommandations pour LCD, par priorité

### P0 — Ne pas se tromper de combat

- **Ne pas cloner une place de marché.** GreenGo/Localoge/Driing vivent de l'acquisition de voyageurs ; LCD vit de l'opération. Construire un marketplace serait un changement de métier, pas une fonctionnalité.
- **Garder le moat ops + conformité + multi-tenant.** C'est ce qu'aucun des huit ne sait faire : ménage, EDL, stocks, sinistres, police, taxe de séjour, Factur-X/FEC, mandats, RLS.
- **Finir le tunnel de paiement direct** (`/reserver/[ref]/checkout`) : acompte, solde, caution, remboursement, relances, webhook idempotent. Tot-Ora et Amenitiz en font un argument de vente.

### P1 — Combler les écarts qui bloquent la vente

- **Distribution** : pousser la connexion certifiée (Beds24/Channex) et mesurer le taux de sync réel sur 10–20 lots ; sans cela, le discours « temps réel » reste fragile.
- **Mobile** : une app native (ou une PWA installable de qualité) pour propriétaires et prestataires ; c'est le point le plus visible face à GreenGo/Localoge/Amenitiz/Lodgify.
- **Pricing** : saisons, week-ends, prix à la semaine, last-minute, min-stay, prix par canal. Tot-Ora le fait dans sa démo ; Lodgify l'inclut ; LCD a `/hote/prix` mais doit le rendre aussi simple.
- **Inbox** : ajouter WhatsApp et les messages OTA à l'inbox existante ; Amenitiz et Lodgify en font un pilier.
- **Onboarding** : parcours « 30 jours » avec import Airbnb, checklist et un référent ; c'est ce qui fait vendre Tot-Ora et Amenitiz.

### P2 — Differencier

- **Comparateur de prix** « ce que vous payez sur Airbnb/Booking vs en direct » : simple, honnête, mesurable ; c'est la meilleure idée de Driing.
- **Promesse chiffrée** à la Boostly : « X % de direct en 90 jours » ou « coût OTA économisé », avec un calculateur sur la landing.
- **Assistant IA sourcé** : réglementation française datée + données de l'opération, pas un chatbot généraliste. Tot-Ora le fait déjà ; LCD peut le faire mieux avec ses sources et son ops.
- **Partenariats canaux** : GreenGo et Localoge comme canaux de test, avec iCal au minimum ; Driing comme annuaire/lead gen si le volume le justifie.
- **PSP** : **Stancer** (0,7 % + 0,15 €, capture différée et SEPA confirmées par son SDK) est le challenger tarifaire le moins cher ; l'auditer en sandbox avant de le brancher, et garder Stripe pour la caution/Connect. Voir `docs/analyses/PSP-ALTERNATIVES-2026-12.md`.

## 6. Corrections à apporter au screening du 2026-11-26

| Élément | Ce que disait le screening | Réalité au 2026-12-05 |
|---|---|---|
| Driing | `driing.io` | Le `.io` ne résout plus ; le service est sur `driing.co` |
| Tot-Ora | `tot-ora.com` | Le `.com` ne résout plus ; le service est sur `tot-ora.fr` |
| Locadirect | URL non vérifiée | Aucun service identifiable ; `locadirect.fr` = location d'échafaudages |
| GreenGo | candidat plausible | Confirmé : plateforme française de locations éco-responsables, 34 000 logements |
| Localoge | candidat plausible | Confirmé : place de marché française, 3 % + 3 %, app iOS/Android |

## 7. Fiches détaillées

| # | Fiche | Ce qu'on y trouve |
|---|---|---|
| 01 | [Driing](01-driing.md) | Place de marché 0 %, livret d'accueil, annuaire de conciergeries |
| 02 | [Tot-Ora](02-tot-ora.md) | PMS-lite 1–5 logements, channel manager, site, Stripe, ménage, finances |
| 03 | [GreenGo](03-greengo.md) | OTA éco-responsable, 14 %, iCal + channel managers, app |
| 04 | [Localoge](04-localoge.md) | Place de marché 3 % + 3 %, Stripe, iCal, app, co-hôtes |
| 05 | [Locadirect](05-locadirect.md) | Enquête d'identification, conclusion |
| 06 | [Lodgify](06-lodgify.md) | Référence PMS + channel manager + site, synthèse de l'analyse existante |
| 07 | [Boostly](07-boostly.md) | Agence site direct + marketing + académie, garantie 65 % |
| 08 | [Amenitiz](08-amenitiz.md) | PMS hôtelier, 150+ OTA, paiements, POS, IA, conformité |

## 8. Statut des écarts au 2026-12-06

Le plan de comblement est la spec `specs/009-comblement-divergences` ; la
recette datée est dans `docs/ops/recette-2026-12/README.md`. Statut réel :

| Écart identifié | Statut | Limite |
|---|---|---|
| Paiement direct complet (acompte, solde, remboursement) | Livré (US1) | Preuve Stripe sandbox manquante |
| Caution par empreinte | Livré (US2) | Capture réelle Stripe non exécutée |
| Import d'annonce + onboarding | Livré (US3, collage d'annonce) | Navigateur embarqué sur OTA écarté par décision (ADR-11, CGU Airbnb/Booking) ; preuve < 30 min non faite |
| Saisons, prix par canal, last-minute, gap night, remise, plancher | Livré (US4) | — |
| Inbox WhatsApp + OTA | WhatsApp livré (US5) | Compte Meta réel ; OTA non exposé par les fournisseurs iCal |
| Guide QR, PDF, recommandations, message, hors ligne | Livré (US6) | — |
| Avis OTA, agrégation, relances J+1/J+7 | Livré (US7) | Import par API fournisseur non disponible sans compte OTA |
| Site direct, widget, domaine, blog/FAQ/villes, comparateur | Livré (US8) | — |
| Distribution certifiée, prix par canal poussés, mapping, stop-sell | Livré (US9) | Preuves sandbox fournisseur et Stancer/BTCPay manquantes |
| PWA installable, push web, guide hors ligne | Livré (US10) | Capacitor et push avec clés réelles non faits |
| Académie, calculateur, conformité publique sourcée | Livré (US11) | Relecture juridique des libellés à faire |

## 9. Annexes

- Décision d'import (CGU Airbnb/Booking) : `docs/decisions/ADR-11-import-annonce-cgu.md`

- [Matrice de fonctionnalités (CSV)](features.csv)
- [Sources, dates et limites d'observation](sources.md)
- Analyse Lodgify existante : `docs/analyses/LODGIFY-VS-LCD-2026-11.md`
- Screening d'origine : `docs/analyses/ALTERNATIVES-RESERVATION-DIRECTE-2026-11.md`
- Comparaison existante : `docs/analyses/ALTERNATIVES-VS-LCD-V2-2026-11.md`
- Registre REA : `docs/registres/teardowns-rea.md`
- Runbook lab : `docs/runbook-setup-lab-rea.md`
