# 06 — Lodgify

```text
Statut : ACTIF — synthèse de l'analyse existante + vérification tarifs 2026-12-05
Dernière vérification : 2026-12-05
URL observée : https://www.lodgify.com/fr/
Analyse de référence : docs/analyses/LODGIFY-VS-LCD-2026-11.md (487 lignes, 2026-11-06)
Méthode : pages publiques FR + App Store ; aucun compte créé
```

## 1. Identité et positionnement

Lodgify est un **logiciel de gestion de locations saisonnières** (PMS + channel manager + site de réservation) destiné aux hôtes et gestionnaires de 1 à 50+ logements, dans 180 pays. C'est la référence du panel et la cible de parité de LCD (`specs/002-parite-lodgify`).

- **0 % de commission** sur les réservations ;
- **1 % de frais** sur les paiements en ligne ;
- à partir de **12 €/mois** (Basic, engagement 2 ans) ;
- essai gratuit de 7 jours sans carte ;
- 4,8/5 sur +5 000 avis.

## 2. Tarifs vérifiés le 2026-12-05

La page tarifs affiche des montants en dollars sur la version FR (`$14`, `$26`, `$47`, `$68 /mois`), avec des remises annuelles (-20 %) et bisannuelles (-25 %). Les prix affichés sont **hors taxes** et dépendent du nombre de logements.

| Plan | Prix affiché | Positionnement | Inclus |
|---|---|---|---|
| **Basic** | $14/mois | 1 propriété | Calendrier unifié Airbnb/Abritel/Booking, inbox IA, onboarding autonome, Dynamic Pricing 3 mois |
| **Starter** | $26/mois | ≤ 2 propriétés | + créateur de site no-code, widget, tarifs personnalisés, paiements sécurisés, rapports, co-hôte |
| **Professional** | $47/mois | Automatisation | + onboarding personnalisé, messages automatisés, Google Location de Vacances, collecte manuelle, support téléphonique, Dynamic Pricing inclus, Swikly 12 mois (France) |
| **Ultimate** | $68/mois | Équipe | + gestion des tâches, enregistrement des invités, paiements propriétaires, factures, analyses avancées, app mobile avec guide, Turno offert, support prioritaire |

- **Dynamic Pricing** inclus dans Professional et Ultimate (propulsé par Beyond, jusqu'à 18 mois, avec explication du prix).
- **Swikly** offert 12 mois pour les nouveaux clients français (caution).
- **Turno** offert en Ultimate (externalisation des turnovers).
- **Onboarding personnalisé** valorisé $700, inclus Starter/Professional/Ultimate.

## 3. Fonctions (synthèse de l'analyse 2026-11)

L'analyse existante couvre 44 pages marketing, 334 articles d'aide et la documentation API. Les fonctions principales :

### 3.1 Distribution

- Channel manager **API officielle** Airbnb, Booking.com, Vrbo/Abritel, Expedia.
- iCal pour le reste, Google Vacation Rentals.
- Calendrier unifié, prix et disponibilités synchronisés.
- Intégrations PMS partenaires (27+).

### 3.2 Site et réservation directe

- Builder no-code, templates, pages illimitées, blog, domaine gratuit (plans annuels).
- SEO, 32 langues, widget externe, système d'avis.
- Moteur de réservation sans commission.
- Sous-domaine gratuit, domaine personnalisé.

### 3.3 Messagerie

- Inbox unifiée Airbnb/Booking/Vrbo + email + WhatsApp.
- Réponses rapides, messages automatisés, assistant IA, AI Co-Host.
- Support SMS.

### 3.4 Paiements

- Stripe, PayPal, Payyo ; acompte/solde, caution (Swikly), préautorisation, 3DS2.
- Factures, remboursements, paiements manuels.
- 1 % de frais sur les paiements en ligne.

### 3.5 Pricing

- Dynamic Pricing (Beyond) inclus Pro/Ultimate.
- Prix par saison, durée, suppléments, promotions, taxes.
- Explication du prix, contrôle de la stratégie.

### 3.6 Ops

- Gestion des tâches et du ménage, Turno en Ultimate.
- Enregistrement des invités, guide numérique, app mobile hôte et voyageur.
- Serrures connectées (Smart Locks).
- Paiements propriétaires et relevés détaillés.

### 3.7 Plateforme

- API v1/v2, webhooks, 25+ intégrations, MCP beta, Zapier.
- Rapports, analyses, gestion des permissions.
- Conformité internationale (pas de conformité FR spécifique : Factur-X, taxe de séjour, police).

## 4. App Store (vérifié le 2026-12-05)

- **Lodgify - Vacation Rental App** : 4,24/5, 70 notes. Gestion des réservations, calendrier, inbox, tâches, notifications.
- **Lodgify Guest** : app voyageur (guide, check-in).

## 5. Comparaison avec LCD V2

Le détail est dans `docs/analyses/LODGIFY-VS-LCD-2026-11.md`. Synthèse :

| Domaine | Lodgify | LCD V2 | Écart |
|---|---|---|---|
| Modèle | Abonnement SaaS, 0 % commission | Conciergerie opérée | Assumé |
| Distribution | API officielle 4 OTA + GVR | Fournisseurs certifiés + iCal | **Écart LCD** |
| Site direct | Builder no-code, 32 langues | Vitrine + 6 langues + widget | **Écart LCD** (builder) |
| Inbox | OTA + email + WhatsApp + IA | Email/SMS + fils + IA | **Écart LCD** (OTA/WhatsApp) |
| Paiement | Encaissement, acompte, caution | Stripe Checkout, échéancier, caution suivie | **Écart partiel** |
| Pricing | Beyond inclus | 3 stratégies ±8/0/+10 % | **Écart LCD** |
| Ops | Tâches, ménage, serrures | Ménage, EDL, stocks, sinistres, etc. | **Avance LCD** |
| Conformité FR | Internationale | Factur-X, taxe de séjour, police, mandats | **Avance LCD** |
| App mobile | 2 apps natives | PWA | **Écart LCD** |
| API | v1/v2, webhooks, marketplace | API v1, webhooks | **Écart partiel** |

## 6. Ce qu'il faut reprendre

- **Le builder de site** : l'écart le plus visible pour un hôte qui veut un site direct.
- **L'inbox OTA + WhatsApp** : le premier coût caché d'une conciergerie.
- **Le Dynamic Pricing explicable** : Beyond inclus, avec explication du prix.
- **L'onboarding personnalisé** : un spécialiste, 1 à 4 appels, valorisé $700.
- **L'app mobile** : hôte et voyageur, avec guide numérique.

## 7. Ce qu'il ne faut pas copier

- Les 32 langues : maintenir 32 langues coûte cher ; 5–6 suffisent.
- Le builder no-code complet : LCD n'a pas l'équipe pour le maintenir.
- Le self-service de masse : LCD vend une opération, pas un abonnement.
- Les apps natives : la PWA suffit pour le voyageur ; l'app hôte est le vrai manque.

## 8. Limites

- UI connectée non observée, prix négociés inconnus, SLA non mesurés.
- Webhooks OTA non testés, qualité du Dynamic Pricing non prouvée.
- Les prix affichés en dollars sur la page FR sont à convertir et à vérifier avec un devis.
- Les contrats OTA (Connectivity Provider) ne sont pas lus.

## 9. Suite REA / replica

- **Priorité : haute** comme benchmark produit.
- **Analyse existante** : `LODGIFY-VS-LCD-2026-11.md` à relire avant toute décision.
- **replica-recon** : la fiche R-09 (`docs/registres/teardowns-rea.md`) est déjà faite en benchmark public.
- **Plan** : `Plan Comblement Ecarts Lodgify - LCD v1.md` (cité par l'analyse).

## 10. Sources

| # | Source | URL | Date |
|---|---|---|---|
| 1 | Site FR | https://www.lodgify.com/fr/ | 2026-12-05 |
| 2 | Tarifs | https://www.lodgify.com/fr/tarifs/ | 2026-12-05 |
| 3 | Fonctionnalités | https://www.lodgify.com/fr/fonctionnalites/ | 2026-12-05 |
| 4 | App Store | https://apps.apple.com/fr/app/lodgify-vacation-rental-app/id1635159280 | 2026-12-05 |
| 5 | Analyse existante | `docs/analyses/LODGIFY-VS-LCD-2026-11.md` | 2026-11-06 |
| 6 | Fiche R-09 | `docs/registres/teardowns-rea.md` | 2026-11-06 |
