# 03 — GreenGo

```text
Statut : ACTIF — veille publique + FAQ hôtes + centre d'aide
Dernière vérification : 2026-12-05
URL observée : https://www.greengo.voyage/
Support : https://greengosupport.zendesk.com/hc/fr
Méthode : pages publiques + articles d'aide Zendesk (API publique) + App Store
```

## 1. Identité et positionnement

GreenGo est une **plateforme française de réservation d'hébergements éco-responsables**, lancée en 2021 (site) et 2020 (terrain). La promesse : « Ressourcez-vous, mais pas n'importe où » — des lieux uniques, sélectionnés à la main, partout en France.

- **34 000+ logements** revendiqués ;
- **616 000+ nuitées réservées** et **600 000** selon la page d'accueil ;
- **4,8/5** sur Trustpilot (1 256 avis) et **4,96/5** de note hôtes (96 000 séjours) ;
- application iOS/Android (4,87/5, 582 notes) ;
- équipe basée en France, téléphone et e-mail.

C'est une **OTA thématique**, pas un logiciel de gestion. Son intérêt pour LCD est double : canal de distribution pour des logements, et benchmark de sélection/positionnement.

## 2. Modèle économique

| Élément | Valeur | Source |
|---|---|---|
| Commission hôte | **14 % TTC** par réservation | FAQ hébergeurs, 2026-12-05 |
| Abonnement / frais d'inscription | **Aucun** | FAQ hébergeurs |
| Dépôt d'annonce | Gratuit | FAQ hébergeurs |
| Encaissement | GreenGo encaisse le voyageur, reverse à l'hôte **le jour de l'arrivée** (2 jours ouvrés de réception) via Stripe | Article « Comment fonctionne le paiement » |
| Taxe de séjour | Reversée aux collectivités par GreenGo | Article paiement |
| Annulation | Conditions de l'hôte appliquées automatiquement ; frais d'annulation tardive perçus au début du séjour | Article annulation |
| Formation | **Opération Transition** offerte aux hôtes (10 modules : eau, énergie, biodiversité, alimentation, transport, éco-habitat) | FAQ hébergeurs |
| Carte cadeau | Oui, montant libre, valable sur tous les logements | Site |

Le modèle est celui d'une OTA classique, avec une commission plus basse que Booking/Airbnb et une sélection à l'entrée.

## 3. Fonctions côté hébergeur

### 3.1 Inscription et sélection

- Formulaire de demande : prénom, email, téléphone, nom de l'établissement, **lien vers le site ou l'annonce existante**, ce qui plaît aux hôtes, démarche environnementale.
- **Sélection humaine** : « pas d'algorithme, ce sont de vraies personnes qui analysent » durabilité, personnalité, singularité.
- Délai de réponse annoncé : **2 jours ouvrés**.
- Types acceptés : logements insolites, chambres d'hôtes, campings, gîtes, hôtels, chambres chez l'habitant.
- Critères : cadre nature, bâti de caractère, expérience authentique, démarche sincère.

### 3.2 Gestion de l'annonce

- Fiche logement avec photos, description, équipements, localisation.
- **Onglet « Durabilité »** : l'hôte détaille ses initiatives (énergie, tri, biodiversité…).
- Tarification : prix par nuit, réductions selon la durée et les jours de semaine, ensembles de règles par période (haute/basse saison).
- Réductions permanentes et ponctuelles **cumulables** (avertissement explicite dans l'aide).
- Calendrier : synchronisation **iCal** avec Airbnb, Booking et autres ; compatible avec des channel managers (D-edge, Roomcloud, Reservit, Synxis…).
- Réservations : confirmation ou refus des demandes, annulation, modification des dates.

### 3.3 Paiements et facturation

- Espace « Facturation > Paiements » : statut **hôte non professionnel** (email, téléphone, vérification SMS, IBAN) ou **hôte professionnel** (SIREN, représentant, propriétaire/directeur/dirigeant, IBAN).
- Versement à l'arrivée du voyageur, via Stripe.
- Facture de réservation disponible pour le voyageur.
- Remboursements et gestes commerciaux gérés par le support.

### 3.4 Communication

- Messagerie avec le voyageur (avant et pendant le séjour).
- E-mails transactionnels (confirmation, rappel, annulation).
- Support hôte par téléphone (01 76 31 05 00, lun-ven 9-17 h) et e-mail.

## 4. Fonctions côté voyageur

- Recherche par destination, dates, voyageurs ; carte et filtres (piscine, jacuzzi, animaux, vélos, etc.).
- Fiches avec photos, avis vérifiés (4,8/5), localisation, équipements.
- Réservation en ligne, paiement intégral à la réservation ; possibilité d'acompte et de paiement en plusieurs fois (articles d'aide).
- Application mobile (iOS/Android) : réservations, messagerie, découverte.
- Carte cadeau et coffret cadeau.
- « Trouver où partir » : recommandations selon la destination de départ et le mode de transport.
- Comparateur de transports.
- Blog « La Gazette du GreenGo », presse, newsletter (350 000 lecteurs revendiqués).
- Chèque-Vacances accepté.

## 5. Écrans et fonctions observés

| ID | Écran / zone | Contenu | État |
|---|---|---|---|
| S01 | Accueil | Recherche, sélection, carte cadeau, avis, types de logements | Public |
| S02 | Recherche / carte | Filtres, résultats, favoris | Public |
| S03 | Fiche logement | Photos, description, durabilité, avis, calendrier, réservation | Public |
| S04 | Réservation / paiement | Dates, voyageurs, prix, acompte/plusieurs fois, paiement | Public |
| S05 | Devenir hébergeur | Formulaire, critères, FAQ, témoignages | Public |
| S06 | Espace hébergeur | Annonce, calendrier, tarifs, réservations, facturation, durabilité | **Non observé** (compte) |
| S07 | Aide / support | Centre d'aide Zendesk, contact | Public |
| S08 | Carte cadeau | Achat, montant libre, quiz | Public |
| S09 | Blog / Gazette | Contenus SEO, destinations | Public |

## 6. Flux d'usage

### F01 — Hôte : rejoindre GreenGo

```
S05 formulaire (lien annonce, démarche environnementale)
  -> sélection humaine (2 jours ouvrés)
  -> email de confirmation avec lien de création d'annonce
  -> création de la fiche + onglet durabilité
  -> tarifs + calendrier iCal
  -> publication
```

### F02 — Voyageur : réserver

```
S01/S02 recherche -> S03 fiche + avis
  -> S04 dates + paiement (intégral, acompte ou plusieurs fois)
  -> confirmation -> messagerie -> séjour -> avis
```

### F03 — Hôte : être payé

```
réservation -> arrivée du voyageur
  -> versement Stripe sous 2 jours ouvrés
  -> facture disponible
```

## 7. Modèle de données inféré

```
Hôte          id, prénom, email, téléphone, statut (pro/free-lance), IBAN/SIREN, Stripe
Logement      id, hôte_id, titre, photos, destination, équipements, durabilité, statut
Tarif         logement_id, période, prix/nuit, réductions durée/semaine
Calendrier    logement_id, date, statut, source (iCal/CM)
Réservation   id, logement_id, voyageur, dates, montant, commission, statut
Paiement      id, réservation_id, montant, acompte, statut, versement
Avis          id, réservation_id, note, texte
CarteCadeau   id, montant, bénéficiaire, statut
```

Confiance : moyenne à haute pour les entités visibles ; faible pour les champs internes (sélection, scoring).

## 8. Comparaison avec LCD V2

| Domaine | GreenGo | LCD V2 | Lecture |
|---|---|---|---|
| Rôle | OTA thématique | OS de conciergerie + site direct | Complémentaires |
| Commission | 14 % TTC | 0 % sur direct, abonnement conciergerie | Modèles différents |
| Distribution | Propre marketplace + iCal + channel managers | iCal + fournisseurs certifiés + site direct | GreenGo apporte des voyageurs ; LCD apporte l'ops |
| Calendrier | iCal, channel managers | iCal + fournisseurs + planning + buffer | LCD plus fin |
| Paiement | Encaissement plateforme, acompte, plusieurs fois | Stripe Checkout, échéancier, caution | GreenGo a l'acompte/plusieurs fois ; LCD a la caution |
| Sélection | Humaine, critères éco | Aucune (LCD ne sélectionne pas les logements) | Positionnement |
| Durabilité | Onglet dédié, formation | Non | Opportunité de différenciation |
| App mobile | Oui | PWA | GreenGo gagne |
| Ops conciergerie | Aucune | Ménage, EDL, stocks, sinistres, etc. | LCD gagne |
| Support | Téléphone + email, 9-17 h | Support interne | Comparable |
| Tarif hôte | 14 % | Abonnement | GreenGo est plus cher au succès, gratuit à l'entrée |

## 9. Ce qu'il faut reprendre

- **La sélection à l'entrée** et le **récit de marque** : « pas d'algorithme, de vraies personnes ». LCD peut l'utiliser pour son positionnement conciergerie.
- **L'onglet durabilité** : un champ simple, différenciant, que les voyageurs regardent.
- **La formation Opération Transition** : un modèle de contenu offert qui fidélise les hôtes ; LCD peut offrir une formation « bien louer en France ».
- **Le versement à l'arrivée** : un standard de confiance pour l'hôte ; LCD doit afficher clairement ses délais de reversement.
- **La carte cadeau** : un produit simple à forte marge, que LCD pourrait proposer pour des séjours.

## 10. Ce qu'il ne faut pas copier

- Le modèle 14 % : il finance l'acquisition, pas l'ops ; LCD ne peut pas le porter sans équipe commerciale.
- La sélection humaine à l'entrée : elle ne passe pas l'échelle pour une conciergerie multi-logements.
- Le marketing de la durabilité sans preuve : GreenGo a un onglet, pas un label ; LCD doit rester factuel.

## 11. Limites de l'observation

- Aucun compte hôte : l'espace de gestion, les tarifs réels et le calendrier connecté n'ont pas été observés.
- Pas de test de réservation ni de paiement.
- Pas d'audit des CGVU, du taux de conversion, du vrai volume de réservations par logement.
- La sélection et les critères internes ne sont pas publics.
- Les chiffres (34 000 logements, 600 000 nuitées) sont des revendications de la plateforme.

## 12. Suite REA / replica

- **Priorité : moyenne** comme canal, faible comme produit.
- **Action court terme** : inscrire un logement pilote LCD et mesurer les demandes sur 90 jours.
- **replica-entrepreneur** : lire les avis Trustpilot (1 256) et App Store (582) pour comprendre ce que les hôtes aiment/détestent.
- **Teardown** : inutile ; GreenGo est une OTA, pas un logiciel.
- **Fiche REA proposée** : `R-12 — GreenGo (canal, pas teardown)`.

## 13. Sources

| # | Source | URL | Date |
|---|---|---|---|
| 1 | Accueil | https://www.greengo.voyage/ | 2026-12-05 |
| 2 | Devenir hébergeur | https://www.greengo.voyage/hebergeurs-rejoignez-nous | 2026-12-05 |
| 3 | FAQ hébergeurs (commission, iCal, types) | https://www.greengo.voyage/hebergeurs-rejoignez-nous | 2026-12-05 |
| 4 | Centre d'aide | https://greengosupport.zendesk.com/hc/fr | 2026-12-05 |
| 5 | Comment fonctionne le paiement | https://greengosupport.zendesk.com/hc/fr/articles/15007056722589 | 2026-12-05 |
| 6 | Qui encaisse le paiement | https://greengosupport.zendesk.com/hc/fr/articles/19841877515805 | 2026-12-05 |
| 7 | Paramétrer les paiements | https://greengosupport.zendesk.com/hc/fr/articles/15004240501405 | 2026-12-05 |
| 8 | Conditions d'annulation | https://greengosupport.zendesk.com/hc/fr/articles/19840484454557 | 2026-12-05 |
| 9 | Réductions et tarification | https://greengosupport.zendesk.com/hc/fr/articles/37772336536861 | 2026-12-05 |
| 10 | Calendrier et iCal | https://greengosupport.zendesk.com/hc/fr/articles/9455367142685 | 2026-12-05 |
| 11 | Ne pas payer une partie à l'hébergeur | https://greengosupport.zendesk.com/hc/fr/articles/19999480216733 | 2026-12-05 |
| 12 | App Store | https://apps.apple.com/fr/app/greengo-voyagez-local/id6747577565 | 2026-12-05 |
| 13 | CGVU | https://www.greengo.voyage/cgvu.pdf | 2026-12-05 |
