# Alternatives de réservation directe / outils pour locations saisonnières

```text
Statut : ACTIF
Propriétaire : fondateur
Dernière vérification : 2026-11-26 (screening) — voir la mise à jour du 2026-12-05
Source primaire : capture WhatsApp fournie par le fondateur le 2026-11-26 (pièce jointe locale, hors dépôt)
Périmètre : screening pré-teardown des alternatives citées dans la capture ; pas une recommandation produit
Méthode : observation publique uniquement, discipline REA clean-room (§S10 socle v1, R-12 risques)
Mise à jour 2026-12-05 : analyse exhaustive dans `docs/analyses/alternatives-2026-12/`.
  - `driing.io` ne résout plus ; le service est sur `https://www.driing.co/`.
  - `tot-ora.com` ne résout plus ; le service est sur `https://tot-ora.fr/`.
  - Locadirect reste non identifiable ; `locadirect.fr` est un loueur d'échafaudages.
```

## Objet

Documenter les sites et outils nommés dans la capture WhatsApp du 2026-11-26, avec ce qui a pu être vérifié publiquement le 2026-11-26. Ce document est un **screening de veille**, pas une fiche de teardown REA (`R-0X`) : il sert à trier les pistes avant toute observation en lab. Il ne remplace pas `docs/analyses/LODGIFY-VS-LCD-2026-11.md` ; il complète la veille sur des alternatives orientées réservation directe / site hôte.

## Méthode et cadre REA

- **Clean-room / R-12** : comportement et positionnement observés depuis des sources publiques uniquement ; aucune copie de code, design, textes marketing, marques déposées ou assets. Les formulations ci-dessous sont des résumés factuels, pas des reprises.
- **Source primaire** : OCR + lecture de la capture WhatsApp fournie le 2026-11-26. L'OCR est bruité ; les éléments non lisibles sont marqués comme tels.
- **Vérification publique** : requêtes HTTP directes et lecture des pages publiques accessibles le 2026-11-26. Aucun compte créé, aucune connexion, aucun essai produit, aucun audit CGU/tarifs, aucun test de paiement, aucun contournement d'authentification/DRM/paywall, aucune attaque de backend, aucun scraping automatisé.
- **Pas un teardown** : pas de VM lab dédiée, pas de journal des cibles REA rempli avant observation, pas de compte lab propre, pas de fiche `R-0X` dans `docs/registres/teardowns-rea.md`. Toute piste promue au rang de teardown doit suivre `docs/runbooks/runbook-setup-lab-rea.md` et le format de `docs/registres/teardowns-rea.md`.
- Ce document n'est pas un test fonctionnel ni une recommandation d'achat/intégration. Il sert à décider quelles pistes méritent un audit plus profond.

## Éléments extraits de la capture

| Élément capture | Lecture / OCR | Statut de preuve | URL vérifiée | Notes |
|---|---|---|---|---|
| `driing.io` / Driing | Lisible dans la capture. | Confirmé capture | https://driing.io | Nom et domaine lisibles. |
| `tot-ora.com` / Tot-Ora | Lisible dans la capture. | Confirmé capture | https://www.tot-ora.com | Nom et domaine lisibles. |
| `Greengo` | Lisible dans la capture. | Confirmé capture (nom seul) | https://greengo.voyage | URL non lisible dans la capture ; le domaine `greengo.voyage` est un candidat plausible trouvé en recherche publique, mais l'association avec la capture n'est pas certaine. |
| `Localoge` | Lisible dans la capture. | Confirmé capture (nom seul) | https://localoge.com | URL non lisible dans la capture ; `localoge.com` est un candidat plausible trouvé en recherche publique, mais l'association avec la capture n'est pas certaine. |
| `Locadirect` | Lisible dans la capture. | Confirmé capture (nom seul) | Non vérifié | URL non lisible ; les domaines candidats testés (`locadirect.fr`, `locadirect.com`, `locodirect.com`) n'ont pas permis d'identifier avec certitude le service visé. |
| `lodgify.com` | Lisible dans la capture. | Confirmé capture | https://www.lodgify.com | Déjà couvert par `docs/analyses/LODGIFY-VS-LCD-2026-11.md`. |
| `boostly.co.uk` | Lisible dans la capture. | Confirmé capture | https://boostly.co.uk | Alternative réservation directe / site web ; pas auditée en profondeur ici. |
| `amenitiz.com` | Lisible dans la capture. | Confirmé capture | https://amenitiz.com | PMS/hôtellerie ; hors périmètre détaillé de cette note. |
| Autres lignes | Plusieurs lignes non lisibles (OCR bruité, texte tronqué). | Non confirmé | — | À compléter seulement avec une capture plus nette ou la source texte. |

## Fiches vérifiées

### Driing

- **URL vérifiée** : https://driing.io
- **Catégorie** : logiciel de réservation directe / site / moteur pour locations de vacances.
- **Ce que le site public affirme (2026-11-26)** : création de site de réservation directe, synchronisation des calendriers, channel manager, moteur de réservation, paiements en ligne, messagerie centralisée, application mobile, avis Google.
- **Pertinence LCD** : élevée pour la veille « moteur de réservation directe + site + synchro canaux ». Produit comparable à la brique LCD `booking-direct` / `widget-externe` / `site-vitrine`, pas à l'ensemble PMS + ops terrain.
- **Limites de cette vérification** : pas de test produit, pas de vérification tarifaire complète, pas de vérification des intégrations réelles ni des CGU.

### Tot-Ora

- **URL vérifiée** : https://www.tot-ora.com
- **Catégorie** : logiciel/site de réservation directe pour locations saisonnières, avec offre d'accompagnement.
- **Ce que le site public affirme (2026-11-26)** : site de réservation directe, moteur de réservation, synchronisation des annonces/calendriers, multi-annonces, services d'accompagnement/gestion déléguée selon offre.
- **Pertinence LCD** : moyenne à élevée pour la veille « réservation directe + site vitrine ». Moins directement comparable à un PMS/ops complet.
- **Limites de cette vérification** : pas de test produit, pas de vérification tarifaire complète, pas de vérification contractuelle.

### GreenGo (`greengo.voyage`) — candidat pour « Greengo »

- **URL vérifiée** : https://greengo.voyage
- **Catégorie** : plateforme de réservation d'hébergements responsables / éco-tourisme.
- **Ce que le site public affirme (2026-11-26)** : place de marché orientée hébergements responsables, recherche par destination/thématique, mise en avant de critères environnementaux.
- **Pertinence LCD** : faible comme alternative produit ; plus proche d'un canal de distribution / OTA thématique que d'un outil de réservation directe pour hôte.
- **Risque d'ambiguïté** : le nom « Greengo » est générique ; l'association capture ↔ `greengo.voyage` n'est pas confirmée.

### Localoge (`localoge.com`) — candidat pour « Localoge »

- **URL vérifiée** : https://localoge.com
- **Catégorie** : plateforme de location de vacances / courte durée.
- **Ce que le site public affirme (2026-11-26)** : annonces de locations saisonnières, recherche par destination, contact/proposition de valeur orientés voyageurs et/ou propriétaires selon pages publiques.
- **Pertinence LCD** : faible à moyenne comme veille distribution ; pas un équivalent direct d'un moteur de réservation directe intégré au PMS.
- **Risque d'ambiguïté** : l'association capture ↔ `localoge.com` n'est pas confirmée.

### Locadirect — non vérifié

- **Statut** : nom cité dans la capture, service non identifié avec certitude.
- **Action utile** : demander au fondateur l'URL exacte ou une capture plus nette avant de l'ajouter à une comparaison.

## Lecture rapide pour LCD

- **Comparables directs à une brique LCD** : Driing, Tot-Ora, Boostly (et Lodgify, déjà analysé). Ils touchent surtout `site-vitrine`, `booking-direct`, `widget-externe`, parfois `channel-manager`.
- **Canaux / places de marché possibles** : GreenGo candidat, Localoge candidat. Ce ne sont pas des remplacements PMS/ops ; ce sont des pistes de distribution à qualifier.
- **Non comparable / non exploitable en l'état** : Locadirect tant que l'URL/service exact n'est pas confirmé.
- **Signal produit** : aucun signal ne justifie de détourner la roadmap LCD actuelle. Le besoin éventuel est un teardown ciblé sur le tunnel direct/conversion, pas une remise en cause du socle.

## Lecture REA (screening, pas teardown)

| Cible | Type | Signal LCD | Prochaine étape REA | Statut |
|---|---|---|---|---|
| Driing | réservation directe / site / channel manager (allégué public) | Chevauchement direct avec `booking-direct`, `widget-externe`, `site-vitrine`. À comparer sur tunnel direct, sync canaux, UX mobile, preuves SEO/conversion. | Si priorisé : créer fiche `R-11` dans `docs/registres/teardowns-rea.md`, VM lab, compte lab, captures comportementales, journal des cibles. | Screening public uniquement |
| Tot-Ora | réservation directe / site / services (allégué public) | Chevauchement possible avec `site-vitrine` + `booking-direct` ; ressemble aussi à prestation agence. Vérifier si c'est un produit logiciel ou un service opéré. | Si priorisé : qualifier produit vs service avant tout teardown ; si produit, fiche REA dédiée. | Screening public uniquement |
| GreenGo (`greengo.voyage`) | candidat canal / place de marché alternative | Pas un PMS direct comparable à LCD ; plutôt canal de distribution potentiel ou veille positionnement. | Confirmer identité avec le fondateur ; si canal pertinent, traiter en veille distribution, pas en teardown PMS. | Candidat non confirmé |
| Localoge (`localoge.com`) | candidat publicité/location / service territorial | Peu probable comme alternative produit LCD ; possible signal de distribution locale. | Confirmer identité ; sinon classer hors périmètre produit. | Candidat non confirmé |
| Locadirect | nom non résolu | Aucun signal produit exploitable. | Demander URL/capture lisible au fondateur. | Non vérifié |

## Décision / suivi

- **Aucun écart LCD prioritaire identifié à ce stade** : le screening ne prouve pas un manque produit LCD. Il identifie des cibles de veille.
- **Pas de promotion en fiche REA sans cadrage** : avant R-11/R-12..., exiger VM lab isolée, compte lab dédié, journal des cibles, preuves comportementales et limites écrites (`docs/runbooks/runbook-setup-lab-rea.md`).
- **Pas d'intégration / pas de nommage commercial** sans vérifier le service exact, les CGU, les tarifs, le périmètre fonctionnel et l'autorisation d'usage des marques.
- Si l'objectif est la veille « réservation directe », prioriser Driing puis Tot-Ora pour une qualification plus précise.
- Si l'objectif est la veille « canaux de distribution », confirmer d'abord si Greengo/Localoge/Locadirect désignent bien les services publics identifiés ci-dessus.
