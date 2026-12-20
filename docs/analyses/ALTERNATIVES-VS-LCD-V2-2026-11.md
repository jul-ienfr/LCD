# Alternatives vs LCD V2 — screening clean-room public

```text
Statut : BROUILLON DE VEILLE
Propriétaire : fondateur
Dernière vérification : 2026-11-26
Mise à jour : 2026-12-05 — analyse exhaustive des 8 cibles dans `docs/analyses/alternatives-2026-12/` (ce document reste la comparaison courte Driing/Tot-Ora/GreenGo/Localoge)
Source primaire : docs/analyses/ALTERNATIVES-RESERVATION-DIRECTE-2026-11.md (capture WhatsApp 2026-11-26, OCR partiel)
Méthode : synthèse clean-room depuis sources publiques déjà consignées dans le dépôt + documentation LCD V2 ; pas de nouveau teardown, pas de compte créé, pas de test produit
Périmètre : alternatives nommées dans la capture ; pas une recommandation produit
```

**Méthode REA clean-room** : comportement et positionnement observés depuis des sources publiques uniquement. Aucune copie de code, design, textes marketing, marques déposées ou assets. Toute formulation est un résumé factuel, pas une reprise.

**Sources** :
- [ALTERNATIVES-RESERVATION-DIRECTE-2026-11.md](ALTERNATIVES-RESERVATION-DIRECTE-2026-11.md) — screening source (capture WhatsApp, vérifications publiques du 2026-11-26).
- [LODGIFY-VS-LCD-2026-11.md](LODGIFY-VS-LCD-2026-11.md) — comparaison Lodgify détaillée.
- Capacités LCD V2 documentées : [etat-reel.md](../registres/etat-reel.md), [specs/002-parite-lodgify/matrice-fr.md](../../specs/002-parite-lodgify/matrice-fr.md), [specs/002-parite-lodgify/spec.md](../../specs/002-parite-lodgify/spec.md), [10-exigences-produit.md](../10-exigences-produit.md), [README.md](../../README.md).

## Référence LCD V2 (point de comparaison)

Ce qui est documenté comme réel/planifié dans LCD V2 au 2026-11-14/23 :

| Domaine | État LCD V2 documenté | Source |
|---|---|---|
| Modèle | Conciergerie opérée : FULL 25 % brut HT, PILOTAGE 149 €/logement/mois, KIT 890 € + 240 €/an ; pas un SaaS self-service 0 % commission. | [README.md](../../README.md), [LODGIFY-VS-LCD-2026-11.md](LODGIFY-VS-LCD-2026-11.md) |
| Distribution / canaux | iCal export/import **O** ; sync dispo/tarifs/restrictions/modifs OTA **P** via adaptateurs/fournisseurs ; APIs Airbnb/Booking/Vrbo/Expedia/GVR natives **N/Externe** (partenariat Beds24/Channex envisagé). | [matrice-fr.md](../../specs/002-parite-lodgify/matrice-fr.md) FR-001..010 |
| Site public / réservation directe | US site public dans spec 002 ; moteur `booking-direct` maison (prototype Phase 1-2, stdlib, `:8095`, local) avec catalogue/dispo/devis/brouillon/confirmation 1-tap ; Stripe checkout préparé, pas d'encaissement auto. Pas de builder no-code public clé en main. | [spec.md](../../specs/002-parite-lodgify/spec.md) US2, `custom/booking-direct/README.md` |
| Paiements | Intégration Stripe/PayPal prévue (FR-014/015) ; caution/empreinte/dépôt (FR-017) ; factures/remboursements/TVA (FR-018..020) — majoritairement **Fait/Partiel** selon matrice, avec dépendances externes. | [matrice-fr.md](../../specs/002-parite-lodgify/matrice-fr.md) FR-011..020 |
| Inbox / messagerie | Inbox multicanal, templates, réponses rapides, règles, IA brouillon, SLA, WhatsApp partiel — **Fait/Partiel** selon matrice ; l'IA ne doit pas envoyer seule. | [matrice-fr.md](../../specs/002-parite-lodgify/matrice-fr.md) FR-021..030 |
| Pricing | Moteur maison `pricing-engine` (bornes 75/290, K saison/events/WE/occ/durée/lastmin, gap-night, reco OTA 1-tap, écriture auto direct seul) ; pricing externe Beyond/PriceLabs **Externe/ADR**. | `custom/pricing-engine/README.md`, [ADR-03-pricing.md](../decisions/ADR-03-pricing.md) |
| Ops / conciergerie | Tâches ménage, dispatch prestataires, caution, facturation/compta, inventaire, extras/upsell, passerelle parc, JEV gateway — moteurs custom nombreux. Hors périmètre PMS hôtelier complet. | `custom/*/README.md`, [etat-reel.md](../registres/etat-reel.md) |
| Reporting | Relevés propriétaires, factures, exports CSV/iCal ; certains items externes (Lodgify Capital inexistant). | [matrice-fr.md](../../specs/002-parite-lodgify/matrice-fr.md) FR-041..046 |
| API / intégrations | API interne, webhooks sortants, RLS, auto-hébergé ; API publique/marketplace **plus tard**. | [LODGIFY-VS-LCD-2026-11.md](LODGIFY-VS-LCD-2026-11.md) §4.11 |
| Mobile / apps | Frontend web SvelteKit + PWA évoquée ; pas d'apps natives Host/PM/Guest type Lodgify documentées comme livrées. | [etat-reel.md](../registres/etat-reel.md), [LODGIFY-VS-LCD-2026-11.md](LODGIFY-VS-LCD-2026-11.md) |

**Légende** : **O** = documenté/fait ; **P** = partiel ou dépendance externe ; **N** = absent/hors périmètre ; **Externe** = bloqué par contrat/compte/certification.

---

## Comparaison synthétique

| Alternative | Catégorie observée | Cible apparente | Chevauchement LCD V2 | Écart principal vs LCD V2 documenté | Risque / limite du screening |
|---|---|---|---|---|---|
| **Driing** (`driing.io`) | Site de réservation directe + moteur + synchro canaux + app mobile | Hôtes / gestionnaires de locations | Fort sur site direct, moteur, calendrier, paiements, messagerie | LCD a un `booking-direct` prototype local et une spec site public, mais pas de builder/site public hébergé clé en main, pas d'app mobile native documentée, pas de CM natif complet. | Claims page d'accueil non audités ; pas de test paiement/sync/CGU. |
| **Tot-Ora** (`totorapms.com`) | PMS/location saisonnière avec réservation directe, CM, site, paiements, ops | Conciergeries / agences / gestionnaires | Fort sur PMS + CM + site + paiements + ops | Recouvre une partie de l'ambition PMS/ops de LCD, mais LCD V2 est orienté conciergerie opérée + moteurs custom + RLS/auto-hébergement ; Tot-Ora ne remplace pas les briques métier LCD spécifiques (copro, caution, compta, dispatch, JEV, box). | Screening public uniquement ; profondeur fonctionnelle réelle inconnue. |
| **Boostly** (`boostly.co.uk`) | Site web / réservation directe / formation | Hôtes, surtout UK | Moyen sur site direct / acquisition | Boostly couvre surtout acquisition/site/conversion ; LCD couvre exploitation complète. Pas un PMS/ops substitut. | Positionnement UK/formation ; fonctionnalités PMS non observées. |
| **GreenGo** (`greengo.voyage`, candidat) | Place de marché / OTA thématique responsable | Voyageurs / hôtes responsables | Faible côté produit ; moyen côté canal | Canal de distribution potentiel, pas un outil de gestion. Ne comble pas les écarts PMS/CM/site de LCD. | Association capture↔domaine non confirmée. |
| **Localoge** (`localoge.com`, candidat) | Plateforme d'annonces / location vacances | Voyageurs / propriétaires | Faible | Canal/annuaire potentiel, pas un PMS ni moteur direct intégré au sens LCD. | Association capture↔domaine non confirmée. |
| **Locadirect** (non vérifié) | Inconnu | Inconnu | Inconnu | Inconnu | Service non identifié ; à ne pas comparer avant confirmation. |

---

## Fiches

### 1. Driing (`driing.io`)

- **Statut screening** : confirmé dans la capture ; site public vérifié le 2026-11-26.
- **Catégorie observée** : logiciel de réservation directe pour locations de vacances.
- **Claims publics observés** : création de site de réservation directe, synchronisation calendriers, channel manager, moteur de réservation, paiements en ligne, messagerie centralisée, application mobile, avis Google.
- **Pertinence LCD** : élevée sur les briques site direct / moteur / synchro / messagerie.

| Axe | Driing (claim public) | LCD V2 documenté | Lecture d'écart |
|---|---|---|---|
| Site vitrine / direct | Site de réservation directe clé en main | Spec site public (US2/US5) ; `booking-direct` prototype local `:8095`, confirmation 1-tap humaine, Stripe préparé | **Écart LCD** : pas de builder/site public hébergé self-service équivalent documenté. |
| Channel manager | Channel manager + synchro calendriers | iCal O ; sync temps réel/tarifs/restrictions/modifs OTA **P** ; APIs OTA natives **N/Externe** | **Écart LCD** : pas de CM natif complet ; dépendance adaptateurs/partenariats. |
| Messagerie | Messagerie centralisée | Inbox multicanal Fait/Partiel, règles/templates, IA brouillon, WhatsApp partiel | **Chevauchement partiel** ; Driing claim une messagerie centralisée, LCD a l'inbox mais maturité/étendue à vérifier côté Driing. |
| Paiements | Paiements en ligne | Stripe/PayPal/factures/caution dans matrice ; checkout Stripe préparé côté `booking-direct` | **Chevauchement partiel** ; LCD plus orienté contrôle humain/compta, Driing plus orienté produit clé en main (à vérifier). |
| Mobile | Application mobile | Pas d'app native documentée ; web/PWA | **Écart LCD**. |
| Ops conciergerie | Peu visible sur la page d'accueil | Fort : dispatch, caution, compta, facturation, inventaire, extras, passerelle parc, JEV | **Avance LCD** sur l'exploitation conciergerie spécifique. |

---

### 2. Tot-Ora / TotoRapms (`totorapms.com`)

- **Statut screening** : confirmé dans la capture ; domaine public observé `totorapms.com` (anciennement cité Tot-Ora). Orthographe à normaliser après confirmation fondateur.
- **Catégorie observée** : PMS location saisonnière / conciergerie avec channel manager, réservation directe, site, paiements, opérations.
- **Claims publics observés** : channel manager, site de réservation directe, paiements, gestion opérations, automatisation, tarifs modulaires annoncés.
- **Pertinence LCD** : élevée sur le périmètre PMS global ; modèle plus proche d'un SaaS PMS que du modèle conciergerie opérée LCD.

| Axe | Tot-Ora (claim public) | LCD V2 documenté | Lecture d'écart |
|---|---|---|---|
| PMS / channel manager | CM + réservation directe + site | iCal O, sync OTA P, APIs natives N/Externe ; inbox/ops/pricing en modules | **Écart LCD** sur CM natif clé en main ; **chevauchement** fort sur ambition PMS. |
| Réservation directe / site | Site de réservation directe | Site public spec + `booking-direct` prototype local | **Écart LCD** sur packaging/site clé en main. |
| Paiements | Paiements intégrés (claim) | Stripe/PayPal/facturation/caution dans matrice ; dépendances externes | **À vérifier** en profondeur ; LCD a forte composante compta/facturation maison. |
| Opérations | Gestion ops / automatisation | Dispatch presta, caution, facturation, compta, extras, inventaire, passerelle parc, JEV | **Avance LCD** probable sur briques conciergerie métier sur-mesure ; profondeur Tot-Ora non auditée. |
| Modèle | SaaS PMS | Conciergerie opérée + auto-hébergement + RLS + moteurs custom | **Différence de modèle**, pas seulement d'écart fonctionnel. |

---

### 3. Boostly (`boostly.co.uk`)

- **Statut screening** : confirmé dans la capture ; site public vérifié le 2026-11-26.
- **Catégorie observée** : site web / réservation directe / accompagnement marketing pour locations de vacances.
- **Claims publics observés** : aide à créer un site de réservation directe ; forte composante acquisition/conversion/formation.
- **Pertinence LCD** : faible à moyenne. Ce n'est pas un PMS d'exploitation comparable à LCD.

| Axe | Boostly (claim public) | LCD V2 documenté | Lecture d'écart |
|---|---|---|---|
| Site direct / acquisition | Cœur d'offre | Site public spec ; `booking-direct` prototype | Boostly plus avancé sur packaging acquisition/site ; LCD plus avancé sur exploitation. |
| PMS / CM / ops | Non cœur d'offre observé | Cœur LCD : canaux, inbox, pricing, ops, compta, caution | **Pas un substitut** ; éventuellement complémentaire côté acquisition. |

### 4. GreenGo (`greengo.voyage`, candidat)

- **Statut screening** : nom lisible dans la capture, URL non lisible ; domaine candidat public plausible, association non confirmée.
- **Catégorie observée (candidat)** : place de marché / OTA thématique orientée hébergements responsables.
- **Pertinence LCD** : faible comme alternative produit ; potentiellement canal de distribution.

| Axe | GreenGo candidat | LCD V2 documenté | Lecture d'écart |
|---|---|---|---|
| Canal de distribution | OTA/marketplace possible | Canaux OTA natifs N/Externe ; iCal O ; partenariats CM envisagés | Si confirmé, serait un **canal partenaire** à évaluer, pas un remplacement PMS. |
| Moteur direct / PMS | Non pertinent | Cœur LCD | Pas comparable. |

### 5. Localoge (`localoge.com`, candidat)

- **Statut screening** : nom lisible dans la capture, URL non lisible ; domaine candidat public plausible, association non confirmée.
- **Catégorie observée (candidat)** : plateforme d'annonces/location vacances.
- **Pertinence LCD** : faible.

| Axe | Localoge candidat | LCD V2 documenté | Lecture d'écart |
|---|---|---|---|
| Distribution | Canal/annuaire possible | Même logique que canal partenaire | Canal potentiel, pas PMS. |
| Gestion exploitation | Non pertinent | Cœur LCD | Pas comparable. |

### 6. Locadirect — non vérifié

- **Statut screening** : nom mentionné dans la capture, service/URL non identifiés avec certitude.
- **Action** : ne pas l'inclure dans une décision produit avant confirmation de l'URL exacte, capture nette, ou texte source.
- **Écart vs LCD V2** : **inconnu**.

---

## Référence Lodgify (comparaison détaillée séparée)

Lodgify n'est pas dans la capture WhatsApp mais sert de référence marché. La comparaison détaillée est maintenue dans [LODGIFY-VS-LCD-2026-11.md](LODGIFY-VS-LCD-2026-11.md).

| Axe | Lodgify (documenté) | LCD V2 (documenté) | Lecture |
|---|---|---|---|
| Modèle | SaaS 0 % commission, 1 % frais paiement | Conciergerie opérée 149 €/logement/mois + 25 % brut HT | Différence de modèle centrale. |
| Canaux natifs | API officielles Airbnb/Booking/Vrbo + iCal | iCal O, sync OTA P, APIs natives N/Externe | **Écart LCD** majeur sur distribution native. |
| Site / direct | Website builder + moteur direct | Spec site public + `booking-direct` prototype local | **Écart LCD** sur packaging clé en main. |
| Dynamic pricing | Intégration Beyond / PriceLabs / Wheelhouse | Moteur maison `pricing-engine`, bornes et règles explicables | Approches différentes ; LCD garde contrôle/règles, Lodgify externalise. |
| Messagerie | Inbox unifiée, IA, WhatsApp | Inbox Fait/Partiel, IA brouillon, WhatsApp partiel | **Écart LCD** sur maturité/étendue à vérifier. |
| Ops / compta conciergerie | Relevés propriétaires, paiements, apps | Compta/facturation/caution/dispatch/inventaire/extras/JEV custom | **Avance LCD** sur opérations conciergerie sur-mesure. |

---

## Synthèse des écarts LCD V2 vs alternatives

| Thème | LCD V2 documenté | Points communs avec alternatives | Écart principal |
|---|---|---|---|
| **Modèle économique** | Conciergerie opérée : 149 €/logement/mois + 25 % brut HT, KIT 890 € + 240 €/an. | Driing, Tot-Ora : SaaS ou abonnement similaire. | LCD n'est pas "0 % commission" ; c'est un modèle de pilotage de conciergerie. |
| **Site vitrine / moteur direct** | `booking-direct` tunnel localhost (Python stdlib) ; US site public vitrine (spec 002). | Driing (site + moteur), Boostly (site), Lodgify (builder no-code). | LCD manque de site vitrine hébergé clé en main + moteur de réservation direct dans l'interface publique. |
| **Canaux / distribution** | iCal (O) ; sync OTA temps réel (P) ; API Airbnb/Booking/Vrbo/Expedia (N natif, partenariat). | Driing (channel manager), Tot-Ora (CM simplifié), GreenGo/Localoge (OTA thématiques). | Pas de channel manager UI natif ; dépendance à des adaptateurs / partenariats externes. |
| **Paiements / pricing** | Moteur pricing maison (clamp formula, bornes 75/290, K saisonniers) ; Stripe préparé 1tap (`booking-direct`). | Driing (paiements en ligne), Beyond/PriceLabs (via partenariat pour Lodgify). | LCD n'a pas de dynamic pricing externe (Beyond/PriceLabs) ni de checkout hébergé clé en main ; pricing est maison et borné. |
| **Messagerie / inbox** | Inbox fournisseurs (`/supervision/fournisseurs`) ; pas IA ni WhatsApp natif. | Driing (messagerie centralisée), Lodgify (inbox unifiée IA + WhatsApp). | Pas de messagerie IA centralisée, pas de WhatsApp natif, pas de triggers auto-messages (§S5). |
| **Reporting / analytics** | Reporting basique via compta/finances moteurs custom ; pas de tableau de bord unifié SaaS. | Lodgify (reporting, relevés, commissions, rôles propriétaires). | LCD manque de tableaux de bord SaaS clé en main, de reporting commissions, et de features "Capital" / rôles propriétaires. |
| **Application mobile** | Non documenté (frontend web SvelteKit). | Driing (app mobile claimée). | Pas d'application mobile documentée dans LCD V2. |

---

## Conclusion et recommandations

- **Aucune alternative ne remplace LCD V2** en tant que produit d'exploitation de conciergerie (PMS + canaux + site + billing). EllesTouchent chacune une brique différente.
- **Driing** est le plus proche globalement d'un "moteur de réservation directe + site + synchro canaux", mais il manque à LCD V2 le site hébergé clé en main, la messagerie IA/WhasApp, et le channel manager UI.
- **Tot-Ora** complète le manque de channel manager simplifié, mais son modèle semble overlapping avec la gestion de calendriers déjà couverte par `ics-sync` (polling 15 min).
- **GreenGo / Localoge** sont des pistes de distribution (canaux OTA thématiques / partenaires), pas de remplacement PMS/ops. Elles viendraient s'ajouter aux partenariats Beds24/Channex déjà envisagés.
- **Boostly** et **Locadirect** (non vérifié) apportent des informations insuffisantes pour une évaluation profonde dans l'état actuel des connaissances.
- **Signal produit** : aucun ne justifie de détourner la roadmap LCD actuelle. Le besoin éventuel est un teardown ciblé sur le tunnel direct/conversion (amélioration de `booking-direct` + site vitrine), pas un remplacement complet.

**Prochaines étapes** (issues déjà référencées dans `tasks.md` du benchmark) :
1. **T001** : Benchmark sandbox Driing (ARI, booking, webhook, messaging, white-label, coût 1/10/30 logements).
2. **T002** : Benchmark sandbox Tot-Ora (mêmes critères).
3. **T005** : Avis juridique/comptable paiement : tenant marchand vs Connect, TVA, caution.
4. **T009** : ADR-03 pricing : compléter et signer `docs/decisions/ADR-03-pricing.md` (moteur maison vs externalisation).
5. **T010** : Fixer le budget partenaire et le plafond de refacturation.

---
*Document généré le 2026-11-26 par observation publique clean-room REA. Aucune compte créé, aucun login, aucun test produit, aucun audit CGU/tarifs, aucun scraping automatisé. Les écarts sont rapportés par comparaison à la documentation LCD V2 en dépôt (`docs/`, `specs/`, `registres/`).*