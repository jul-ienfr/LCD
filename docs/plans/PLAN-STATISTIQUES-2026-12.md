# Plan statistiques et reporting — LCD V2

```text
Statut : PLAN — Lots 0 à 8 livrés le 2026-12-06 (snapshots et partage inclus)
Propriétaire : fondateur
Dernière vérification : 2026-12-06
Périmètre : tous les indicateurs et rapports — hôte, propriétaire, super-admin, API
Base : v2/ (SvelteKit 3, Svelte 5, Drizzle/Postgres, 5 langues)
Décision directrice : un seul dictionnaire de KPI, un seul moteur d'agrégation,
des écrans qui répondent à une question — pas des tableaux de chiffres sans décision
```

## 0. Résumé exécutif

LCD sait aujourd'hui afficher des **totaux justes sur un mois et un écran à la fois**. Il ne sait pas encore répondre aux questions qui font piloter un parc :

- « Est-ce mieux que l'an dernier, ou que le mois dernier ? »
- « Quel logement me coûte de l'argent, une fois le ménage et l'entretien payés ? »
- « D'où viennent mes réservations, et combien me rapportent-elles **nettes** ? »
- « Où est-ce que je perds des voyageurs entre la visite et le paiement ? »

Le plan suit cinq étapes :

1. **Fiabiliser les définitions** — sinon deux écrans donneront deux vérités (occupation, CA, nuits).
2. **Construire un socle unique** — domaine pur, agrégats SQL, séries temporelles, graphiques.
3. **Exposer par public** — cockpit hôte, portail propriétaire, supervision plateforme.
4. **Brancher l'existant** — OTA, extras, relances, avis, ménage, cautions, sinistres, stocks.
5. **Diffuser** — exports, PDF, e-mail programmé, API.

Le projet a déjà une vingtaine d'écrans qui affichent un agrégat, mais **aucune série temporelle, aucune comparaison de périodes, aucun graphique** et presque aucun chiffre net de coûts. Le gros du travail n'est donc pas de « calculer plus », mais de **calculer juste, une seule fois, et au bon endroit**.

---

## 1. Méthode et définitions

### 1.1 Principes

| Principe | Règle |
|---|---|
| Une seule vérité | Chaque indicateur a **une** définition, un **seul** calcul, réutilisé par tous les écrans |
| Période explicite | Toute stat affiche sa période, son fuseau (`Europe/Paris`) et son dénominateur |
| Pas de chiffre inventé | Donnée absente → `—`, jamais `0` ; taux sans dénominateur → `—`, jamais `0 %` |
| Périmètre d'abord | Compte restreint et zone filtrés **avant** l'agrégat, jamais après |
| Argent en centimes | Entiers uniquement ; taux en points de base ; arrondi au plus proche |
| Agrégat en SQL | On ne charge pas 24 mois de lignes pour faire `reduce` en mémoire (FR-026) |
| First-party | Aucun analytics tiers obligatoire ; le journal `suivi_evenements` suffit (FR-071) |
| Accessible | Tableau de données sous chaque graphique ; pas de couleur seule ; contraste et clavier |

### 1.2 Dictionnaire des KPI (à figer avant tout écran)

| KPI | Définition proposée | Piège à éviter |
|---|---|---|
| **Nuit vendue** | Nuit d'une réservation non annulée, **découpée à la nuit** et bornée à la période | Une réservation à cheval ne compte pas 7 nuits en janvier et 7 en février |
| **Nuits disponibles** | Nuits du parc actif sur la période, **moins** les nuits bloquées (travaux, propriétaire, OTA) | Ne pas compter les logements archivés ni les jours futurs d'un mois en cours |
| **Taux d'occupation** | Nuits vendues / nuits disponibles | Ne pas plafonner à 100 % : un dépassement révèle un doublon ou un blocage manquant |
| **Taux d'occupation à date** | Nuits vendues jusqu'à aujourd'hui / nuits disponibles jusqu'à aujourd'hui | À ne pas confondre avec le taux projeté du mois complet |
| **ADR** | CA hébergement / nuits vendues | Le CA doit être proratisé, sinon l'ADR mensuel est faux |
| **RevPAR** | CA hébergement / nuits disponibles | Une baisse du RevPAR ne dit pas si c'est le prix ou l'occupation : ventiler |
| **TRevPAR** | (CA hébergement + extras + frais) / nuits disponibles | Le CA « total » n'est pas le CA « hébergement » |
| **CA net canal** | CA − commission OTA − frais de canal | Aujourd'hui aucune commission n'est stockée par réservation |
| **Panier moyen** | CA / nombre de séjours | Ne pas mélanger séjours annulés et confirmés |
| **Durée moyenne (LOS)** | Nuits vendues / nombre de séjours | Une nuit isolée et un mois complet n'ont pas le même poids |
| **Lead time** | Date d'arrivée − date de création de la réservation | `createdAt` existe déjà ; l'import OTA peut fausser la date |
| **Taux d'annulation** | Annulées / (confirmées + annulées), par **date d'arrivée** | Une annulation de séjour passé doit rester dans sa cohorte d'arrivée |
| **Pick-up 7 j** | Réservations créées sur 7 jours pour une date d'arrivée donnée | À comparer à J-7, pas au mois entier |
| **Taux de conversion** | Conversions first-party / sessions first-party | Le consentement crée un biais : l'afficher |
| **Taux d'attache extras** | Séjours avec au moins un extra / séjours | Déjà calculé dans les prévisions, à réutiliser |
| **Marge par logement** | CA − commission − frais canal − ménage − entretien − dépenses − charges | Aujourd'hui le « net » du rapport ignore ménage et dépenses |
| **DSO / balance âgée** | Encours échu / CA quotidien ; tranches 0-30, 31-60, 61-90, 90+ | Les échéances existent, la balance âgée n'est pas affichée |
| **Coût ménage / nuit** | Coût des ménages rattachés / nuits vendues | Les ménages ont `coutCentimes` et `reservationId` |
| **MTTR incident** | Date de clôture − date de création d'un ticket | `tickets` n'a pas de `closedAt` : à ajouter ou approximer par `updatedAt` |
| **SLA première réponse** | Premier message sortant − premier message entrant d'un fil | `messages_voyageur` a `sens`, `envoyeAt`, `createdAt` |
| **Note moyenne** | Moyenne des notes publiées, par source et par logement | `moyenneAvis` existe ; la tendance manque |
| **Taux de réponse avis** | Avis avec réponse / avis publiés | `reponse` et `repondLe` existent |
| **Taux de recouvrement** | Encaissé / facturé TTC | Les deux existent dans `/hote/compta` |

### 1.3 Découpage temporel

Trois modes, jamais mélangés :

1. **Par nuit** (occupation, ADR, RevPAR, coûts) — la nuit est l'unité, les séjours sont découpés.
2. **Par date d'arrivée** (réservations, annulations, lead time, panier) — le séjour est l'unité.
3. **Par date d'encaissement** (trésorerie, DSO) — le paiement est l'unité.

Chaque écran doit dire lequel il utilise. C'est la principale source d'écarts entre deux rapports.

### 1.4 Incohérences constatées aujourd'hui (à corriger avant d'ajouter des stats)

| # | Constat | Fichier | Effet |
|---|---|---|---|
| 1 | Les nuits d'une réservation à cheval sont comptées en entier | `v2/src/routes/hote/rapports/+page.server.ts` (`nuitsEntre`), `v2/src/domain/releve-proprietaire.ts` | Occupation et CA gonflés sur les mois de bascule |
| 2 | Le CA d'une réservation à cheval est imputé en entier au mois | idem, `v2/src/routes/hote/compta/+page.server.ts`, `v2/src/routes/proprio/+page.server.ts` | Deux mois peuvent compter deux fois le même séjour |
| 3 | Les nuits disponibles ignorent les blocages et les logements archivés | `calculerAggregats` dans `v2/src/domain/releve-proprietaire.ts` | Taux d'occupation sous-estimé |
| 4 | Le taux d'occupation est plafonné à 100 % | `Math.min(1, …)` dans `calculerAggregats` | Masque les doublons et les blocages manquants |
| 5 | Le mois en cours compte tous ses jours, y compris futurs | `/hote`, `/hote/rapports` | Le taux du mois en cours paraît mauvais jusqu'au dernier jour |
| 6 | Le parc de référence diffère : mandats actifs dans les rapports, `statut = actif` dans les prévisions | `rapports`, `previsions` | Deux écrans donnent deux occupations |
| 7 | Le « net » par logement ignore ménage, entretien et dépenses | `/hote/rapports` | Un logement peut paraître rentable et coûter de l'argent |
| 8 | Le mix canal écrase `fournisseur:<code>` en `fournisseur` | `canalDepuisSource` dans `/hote/rapports` | Impossible de comparer Airbnb, Booking, etc. |
| 9 | `operateur` est autorisé par la garde serveur (normalisé en hôte) mais absent des rôles déclarés du lien principal : il ne voyait ni Rapports ni Prévisions dans le menu | `v2/src/lib/navigation/navigation-staff.ts` | Écran invisible pour un rôle pourtant autorisé — corrigé le 2026-12-06 |
| 10 | Aucun graphique, aucune série : uniquement des totaux | tous les écrans | Impossible de voir une tendance |

---

## 2. Inventaire de l'existant (vérifié dans le code)

### 2.1 Briques de calcul déjà écrites

| Brique | Où | État | Ce qu'elle permet déjà |
|---|---|---|---|
| Relevé propriétaire, commission, charges, net | `v2/src/domain/releve-proprietaire.ts` | Branché | Lignes par logement, totaux, agrégats ADR/occupation/RevPAR |
| Alertes de relevé (impayés, marge négative) | `v2/src/domain/alertes-releve.ts` | Branché | Bloc alertes de `/hote/rapports` |
| Prévisions de revenus, upsells, hypothèses | `v2/src/domain/previsions-revenus.ts` | Branché | Projection 3/6/12 mois |
| Performance prix, comparaison RevPAR avant/après | `v2/src/domain/performance-prix.ts` | Branché (prix seulement) | Écart cumulé des décisions de prix |
| Stratégie de prix selon l'occupation 30 j | `v2/src/domain/strategie-prix.ts` | Branché (pricing) | Recommandation de stratégie |
| Statistiques ménage (score, coût, durée) | `statistiquesMenage` dans `v2/src/domain/menage.ts` | Branché (par logement) | Moyennes et alerte qualité |
| Moyennes d'avis et par source | `v2/src/domain/avis.ts` | Branché | Note moyenne, volume par plateforme |
| Moyennes de questionnaires | `v2/src/routes/hote/questionnaires/+page.server.ts` | Branché | Moyenne globale et par critère |
| Score intervenants (qualité, ponctualité) | `v2/src/domain/score-intervenant.ts` | Branché | Classement des prestataires |
| Stats inventaire (rotations, âge, budget) | `v2/src/domain/inventaire.ts` | Branché | État du parc |
| Économie OTA (simulateur public) | `v2/src/domain/economie-ota.ts` | Branché (`/tarifs`) | Comparaison commission OTA vs abonnement |
| Gap nights | `v2/src/domain/gap-nights.ts` | Branché (pricing) | Détection des nuits orphelines |
| Relance panier abandonné | `v2/src/domain/relance-panier.ts` + cron | Branché (envoi) | Candidats, envois, déjà payés |
| Frais par canal | `v2/src/domain/frais-canal.ts` | **Non branché** | Frais animaux/ménage/service par canal |
| Compteurs d'exploitation | `v2/src/lib/server/metriques-exploitation.ts` | Branché (`/api/metrics`) | Exécutions, alertes, Stripe, journaux, jobs |
| Santé fournisseurs | `v2/src/lib/server/sante-fournisseur.ts` | Branché (supervision) | État des connexions OTA |

### 2.2 Écrans qui affichent déjà des statistiques

| Écran | Indicateurs affichés | Période | Comparaison | Graphique | Export |
|---|---|---|---|---|---|
| `/hote` | Nb logements, réservations du mois, CA du mois, compteurs d'actions | Mois courant | Non | Non | Non |
| `/hote/rapports` | CA, occupation, ADR, RevPAR, mix canal, alertes, net par logement | 1 mois + zone | Non | Non | CSV bruts |
| `/hote/previsions` | CA réservé/potentiel, upsells, occupation, ADR, RevPAR, table mensuelle | 1–12 mois | Non | Non | Non |
| `/hote/compta` | CA, HT, TVA + taxe, TTC, encaissé, par logement, paiements | 1 mois + zone | Non | Non | CSV/FEC |
| `/hote/compta/rapprochement` | Écart de rapprochement, lignes orphelines | Import | Non | Non | Modèle CSV |
| `/hote/compta/simulateur` | Simulation fiscale | Année | Non | Non | Non |
| `/hote/depenses` | Total et répartition par catégorie | 1 mois | Non | Non | Non |
| `/hote/conformite` | Logements complets, obligations manquantes | Instant | Non | Non | Non |
| `/hote/menage` | Score moyen, coût moyen, durée moyenne, alerte qualité | Historique du logement | Non | Non | Non |
| `/hote/avis` | Moyenne générale, moyenne par source | Historique | Non | Non | Non |
| `/hote/questionnaires` | Moyenne globale, par critère, par questionnaire | Historique | Non | Non | Non |
| `/hote/prix/recommandations` | RevPAR avant/après, écart cumulé des décisions | Fenêtre de décision | Oui (avant/après) | Non | Non |
| `/hote/intervenants` | Score qualité, ponctualité, preuves validées/refusées | Historique | Non | Non | Non |
| `/hote/inventaire` | Nb biens, rotations, âge moyen, budget | Parc | Non | Non | Non |
| `/hote/entretien` | Coût total des entretiens | Période | Non | Non | Non |
| `/hote/cautions` | Total des cautions, total retenu | Instant | Non | Non | Non |
| `/hote/stocks` | Articles, ruptures, stocks bas | Instant | Non | Non | Non |
| `/hote/acces` | Sessions actives, comptes actifs, admins, sans session | Instant | Non | Non | Non |
| `/hote/suivi` | Visiteurs 30 j, événements, conversions, revenu attribué | 30 jours | Non | Non | Non (purge) |
| `/proprio` | CA, HT, TTC, commission, charges, net par logement, séjours | 1 mois | Liens mois précédent/suivant | Non | Non |
| `/proprio/releves` | Relevés archivés | Par relevé | Non | Non | PDF |
| `/commercial` | Colonnes du pipeline, gagnés, en cours | Instant | Non | Non | Non |
| `/supervision` | Tenants, logements, réservations, utilisateurs, audits 24 h | Instant | Non | Non | Non |
| `/api/metrics` | Compteurs d'exploitation 24 h | 24 h | Non | Prometheus | Prometheus |
| `/tarifs` | Économie annuelle vs OTA (simulateur public) | Simulation | Non | Non | Non |

### 2.3 Exports et API existants

- Exports CSV : réservations, factures, paiements, comptable, FEC, Factur-X, propriétaire, audit, configuration, tenant.
- Relevés propriétaires archivés (`releves_proprietaires`) et envois (`envois_releves`) avec PDF.
- API v1 : disponibilités, logements, prix, réservations, propriétaires, relevés, OpenAPI.
- Aucun endpoint de statistiques, aucune série temporelle, aucun export « stats ».

### 2.4 Observabilité technique

- Prometheus : `lcd_up`, `lcd_ready`, latence DB, exécutions, alertes, Stripe, journaux, connexions bloquées, jobs.
- Supervision : santé disque, TLS, box, alertes, tâches, événements Stripe.
- **Manque** : KPI business par tenant pour le super-admin (GMV, réservations, adoption), SLA des crons, taux de succès OTA consolidé.

### 2.5 Données déjà présentes mais jamais exploitées pour les stats

| Table | Champs utiles | Stats possibles sans migration |
|---|---|---|
| `reservations` | `createdAt`, `voyageurs`, `source`, `statut`, `montantCentimes` | Lead time, LOS, annulations, panier, mix canal, pick-up |
| `blocages` | `debut`, `fin`, `motif` | Nuits disponibles nettes, taux de blocage |
| `fiches_police` | `nationalite`, `verificationStatut`, `createdAt` | Origine des voyageurs, complétude, délais |
| `menages` | `score`, `coutCentimes`, `dureeMinutes`, `reservationId` | Coût/nuit, first-time-right, coût par séjour |
| `tickets` | `createdAt`, `updatedAt`, `priorite`, `statut` | MTTR approximé, volume, récurrence |
| `messages_voyageur` | `sens`, `envoyeAt`, `createdAt`, `canal` | SLA première réponse, volume par canal |
| `cautions` | `montantCentimes`, `montantRetenuCentimes`, `captureLe` | Taux de capture, retenues, litiges |
| `sinistres` | `montantEstimeCentimes`, `montantIndemniseCentimes`, `statut` | Fréquence, coût, récupération |
| `avis` | `note`, `source`, `reponse`, `repondLe`, `createdAt` | Tendance, distribution, taux de réponse |
| `suivi_evenements` | `type`, `page`, `campagne`, `valeurCentimes`, `visiteurId` | Funnel, sources, campagnes, pages |
| `envois_releves` | `envoyeAt`, `statut`, `erreur` | Taux d'envoi, erreurs, délais |
| `depenses` | `categorie`, `imputation`, `dateDepense` | P&L par logement, coût par catégorie |
| `commandes_extras` | `totalCentimes`, `statut`, `reservationId` | Taux d'attache, panier extras |

---

## 3. Catalogue des manques

Légende : **ABSENT** = rien n'existe ; **PARTIEL** = brique ou écran incomplet ; **PRÊT** = donnée et calcul existent, il ne manque que l'affichage.

### 3.1 Socle analytique (transverse)

| # | Indicateur / capacité | État | Donnée | Valeur | Effort |
|---|---|---|---|---|---|
| A1 | Séries temporelles (jour, semaine, mois, trimestre, année) | ABSENT | Toutes | Critique | M |
| A2 | Comparaison période précédente / N-1 / objectif | ABSENT | Toutes | Critique | M |
| A3 | Graphiques accessibles (ligne, barres, heatmap, sparkline) | ABSENT | Toutes | Critique | M |
| A4 | Sélecteur de période unifié + période personnalisée | PARTIEL (mois seul) | — | Critique | S |
| A5 | Table de snapshots journaliers pour l'historique figé | ABSENT | — | Moyenne | M |
| A6 | API de statistiques + OpenAPI + scopes | ABSENT | — | Moyenne | M |
| A7 | Export des chiffres calculés (CSV/XLSX/PDF) | ABSENT (CSV bruts seulement) | — | Haute | M |
| A8 | Rapport programmé par e-mail | PARTIEL (relevés propriétaires) | — | Haute | M |
| A9 | Alertes sur seuils de KPI (occupation, marge, DSO) | PARTIEL (impayés, marge négative) | — | Haute | S |
| A10 | Cache et pré-agrégation par tenant | ABSENT | — | Moyenne | M |

### 3.2 Performance locative et pricing

| # | Indicateur | État | Donnée | Valeur | Effort |
|---|---|---|---|---|---|
| B1 | Courbe 12 mois du CA, de l'occupation, de l'ADR, du RevPAR | ABSENT | Oui | Critique | M |
| B2 | ADR / RevPAR / occupation **par logement** | PARTIEL (occupation globale) | Oui | Critique | S |
| B3 | Classement des logements par contribution au CA et au net | ABSENT | Oui | Haute | S |
| B4 | Performance par zone | ABSENT (filtre zone seul) | Oui | Haute | S |
| B5 | Calendrier heatmap occupation × prix | ABSENT | `tarifs`, réservations | Haute | M |
| B6 | Lead time (distribution et moyenne) | ABSENT | `createdAt` | Haute | S |
| B7 | Durée de séjour (distribution, moyenne) | ABSENT | Oui | Haute | S |
| B8 | Taux d'annulation par canal, logement, lead time | ABSENT | `statut` | Haute | S |
| B9 | Pick-up / pace / booking curve | ABSENT | `createdAt` | Haute | M |
| B10 | Part du last-minute et des séjours courts | ABSENT | Oui | Moyenne | S |
| B11 | Nuits orphelines (gap nights) : volume et CA potentiel | PARTIEL (pricing) | `gap-nights` | Haute | S |
| B12 | Taux de blocage et motifs (travaux, propriétaire, OTA) | ABSENT | `blocages` | Moyenne | S |
| B13 | Saisonnalité (mois × année, jour de semaine) | ABSENT | Oui | Moyenne | M |
| B14 | Élasticité prix / occupation | ABSENT | `tarifs` + réservations | Moyenne | L |
| B15 | Impact des décisions de prix (RevPAR avant/après) | PARTIEL (`/hote/prix/recommandations`) | Oui | Haute | S |
| B16 | Taux d'acceptation des recommandations de prix | ABSENT | `recommandations_prix` | Moyenne | S |

### 3.3 Revenus, coûts et rentabilité

| # | Indicateur | État | Donnée | Valeur | Effort |
|---|---|---|---|---|---|
| C1 | CA hébergement vs CA total (extras, frais) | PARTIEL (prévisions) | Oui | Haute | S |
| C2 | Commission OTA et frais de canal par réservation | ABSENT | **Non stocké** | Critique | M + migration |
| C3 | CA net par canal | ABSENT | Dépend de C2 | Critique | M |
| C4 | Part du direct dans le CA | PARTIEL (mix canal brut) | Oui | Haute | S |
| C5 | Coût d'acquisition par canal | ABSENT | Dépend de C2 + dépenses marketing | Moyenne | M |
| C6 | Taux d'attache et panier des extras | PARTIEL (prévisions) | Oui | Haute | S |
| C7 | Marge par logement (tous coûts) | PARTIEL (net sans ménage/dépenses) | Oui | Critique | M |
| C8 | P&L simplifié par logement (revenus − coûts) | ABSENT | Oui | Critique | M |
| C9 | Seuil de rentabilité (occupation minimale) | ABSENT | Oui | Haute | M |
| C10 | Coût ménage par séjour et par nuit | ABSENT | Oui | Haute | S |
| C11 | Coût entretien / sinistres par logement | ABSENT | Oui | Haute | S |
| C12 | Dépenses par catégorie et par imputation | PARTIEL (`/hote/depenses`) | Oui | Haute | S |
| C13 | Facturé vs encaissé, DSO, balance âgée | PARTIEL (encaissé total) | Oui | Critique | S |
| C14 | Taux de recouvrement et efficacité des relances | ABSENT | `relances_factures` | Haute | S |
| C15 | Taux de rapprochement bancaire | PARTIEL (écart) | Oui | Moyenne | S |
| C16 | Taxe de séjour collectée / attendue / reversée | PARTIEL (collectée) | Oui | Haute | M |
| C17 | Trésorerie prévisionnelle (encaissements à venir) | ABSENT | `echeances_paiement` | Haute | M |

### 3.4 Demande, conversion et marketing

| # | Indicateur | État | Donnée | Valeur | Effort |
|---|---|---|---|---|---|
| D1 | Visiteurs et sessions par jour | PARTIEL (30 j agrégés) | `suivi_evenements` | Haute | S |
| D2 | Funnel visite → page logement → demande → réservation → paiement | ABSENT | Oui | Critique | M |
| D3 | Taux de conversion par logement | ABSENT | Oui | Haute | M |
| D4 | Sources et campagnes UTM (volume, conversion, CA) | PARTIEL (totaux) | `campagne`, `referrer` | Haute | M |
| D5 | Pages les plus vues et taux de rebond | ABSENT | `page`, `sessionId` | Moyenne | S |
| D6 | Paniers abandonnés : volume, valeur, taux de récupération | PARTIEL (cron) | Oui | Haute | S |
| D7 | Performance des promotions (utilisations, CA, remise, marge) | ABSENT | `promotions` + réservations | Haute | M |
| D8 | Demandes de séjour : volume, qualification, conversion, délai | ABSENT | `demandes_sejour` | Haute | S |
| D9 | Demandes refusées et motifs | ABSENT | Oui | Moyenne | S |
| D10 | Recherches sans résultat (si journalisées) | ABSENT | Non journalisé | Faible | M |
| D11 | Appareils / navigateurs (user-agent) | ABSENT | `user_agent` | Faible | S |
| D12 | Consentement : part des visiteurs mesurés | ABSENT | `consentement` | Moyenne (biais) | S |

### 3.5 Voyageurs et séjour

| # | Indicateur | État | Donnée | Valeur | Effort |
|---|---|---|---|---|---|
| E1 | Nouveaux vs récurrents | ABSENT | Email/nom + historique | Haute | M |
| E2 | Taux de fidélisation / LTV simple | ABSENT | Oui | Moyenne | M |
| E3 | Origine géographique (nationalité) | ABSENT | `fiches_police` | Haute | S |
| E4 | Taille de groupe (voyageurs) | ABSENT | `voyageurs` | Moyenne | S |
| E5 | Panier moyen par voyageur | ABSENT | Oui | Moyenne | S |
| E6 | Saisonnalité de la clientèle | ABSENT | Oui | Moyenne | S |
| E7 | Cohortes d'arrivée (mois de réservation) | ABSENT | `createdAt` | Moyenne | M |
| E8 | Répartition par logement et par type de séjour | ABSENT | Oui | Moyenne | S |

### 3.6 Avis et réputation

| # | Indicateur | État | Donnée | Valeur | Effort |
|---|---|---|---|---|---|
| F1 | Évolution de la note moyenne | ABSENT | Oui | Haute | S |
| F2 | Distribution des notes (1 à 5) | ABSENT | Oui | Haute | S |
| F3 | Taux de réponse aux avis | ABSENT | `reponse` | Haute | S |
| F4 | Délai moyen de réponse | ABSENT | `repondLe` | Moyenne | S |
| F5 | Note par logement et par source | PARTIEL (source) | Oui | Haute | S |
| F6 | Corrélation note / prix / occupation | ABSENT | Oui | Moyenne | M |
| F7 | Avis négatifs récurrents (thèmes) | ABSENT | Texte libre | Faible (NLP) | L |

### 3.7 Exploitation et qualité

| # | Indicateur | État | Donnée | Valeur | Effort |
|---|---|---|---|---|---|
| G1 | Ménage : coût, score, durée par logement et par intervenant | PARTIEL (par logement) | Oui | Haute | S |
| G2 | Ménage validé du premier coup / retouches | ABSENT | `menage_taches` | Haute | M |
| G3 | Retards de ménage vs arrivée | ABSENT | `date`, réservation | Haute | S |
| G4 | Missions : volume, délai, taux de preuves refusées | PARTIEL (score intervenants) | Oui | Haute | S |
| G5 | Charge par intervenant et par zone | ABSENT | `missions` | Moyenne | S |
| G6 | Incidents : volume, MTTR, récurrence, coût | ABSENT | `tickets` | Critique | S |
| G7 | SLA messagerie (première réponse, résolution) | ABSENT | `messages_voyageur` | Haute | S |
| G8 | Escalades et fils sans réponse | PARTIEL (règles) | Oui | Haute | S |
| G9 | États des lieux : écarts, litiges, délais | ABSENT | `etats_des_lieux` | Haute | M |
| G10 | Cautions : capture, retenues, délais de restitution | PARTIEL (totaux) | Oui | Haute | S |
| G11 | Sinistres : fréquence, coût, indemnisation, délai | ABSENT | Oui | Haute | S |
| G12 | Stocks : consommation, ruptures, rotation, coût | PARTIEL (ruptures) | Oui | Moyenne | S |
| G13 | Objets trouvés : volume, restitution, délai | ABSENT | `objets_trouves` | Faible | S |
| G14 | Accès / serrures : codes émis, révocations, échecs | ABSENT | `acces_serrure` | Moyenne | S |
| G15 | Box HA : uptime, commandes, latence, erreurs | PARTIEL (supervision) | `commandes_ha`, `etats_ha` | Moyenne | S |

### 3.8 Fiscalité, conformité et RGPD

| # | Indicateur | État | Donnée | Valeur | Effort |
|---|---|---|---|---|---|
| H1 | Taxe de séjour : collectée, attendue, reversée, écart | PARTIEL | `factures` | Haute | M |
| H2 | TVA : base, taux, montant, exports | PARTIEL (compta) | Oui | Haute | S |
| H3 | Fiches police : complétude, nationalités, délais | ABSENT | Oui | Haute | S |
| H4 | Conformité annonces : taux, obligations manquantes | PARTIEL (`/hote/conformite`) | Oui | Haute | S |
| H5 | RGPD : demandes, purges, délais, incidents | ABSENT | `rgpd_registres` | Moyenne | S |
| H6 | Audit : actions par famille, utilisateurs actifs, purges | PARTIEL (`/hote/audit`) | Oui | Moyenne | S |
| H7 | Sécurité : sessions, échecs de connexion, clés expirées | PARTIEL (`/hote/acces`) | Oui | Moyenne | S |

### 3.9 Propriétaires

| # | Indicateur | État | Donnée | Valeur | Effort |
|---|---|---|---|---|---|
| I1 | Tendance 12 mois du net propriétaire | ABSENT | Oui | Critique | M |
| I2 | Rendement par logement (net / CA, net / nuit) | PARTIEL (net mensuel) | Oui | Haute | S |
| I3 | Taux de vacance et occupation par logement propriétaire | ABSENT | Oui | Haute | S |
| I4 | Comparaison entre logements du même propriétaire | ABSENT | Oui | Haute | S |
| I5 | Relevés : envois, erreurs, délais, consultation | PARTIEL (archive) | `envois_releves` | Moyenne | S |
| I6 | Délai de paiement propriétaire | ABSENT | `paiements_proprietaires` | Haute | S |
| I7 | Litiges / contestations de relevé | ABSENT | Non stocké | Moyenne | M + migration |
| I8 | Projection du net propriétaire | ABSENT | Prévisions | Haute | M |

### 3.10 Supervision plateforme

| # | Indicateur | État | Donnée | Valeur | Effort |
|---|---|---|---|---|---|
| J1 | GMV et CA par tenant | ABSENT | Oui | Haute | S |
| J2 | Tenants actifs, nouveaux, suspendus | PARTIEL (liste) | `tenants` | Haute | S |
| J3 | Adoption des modules par tenant | ABSENT | `modules_tenant` | Haute | M |
| J4 | Santé OTA consolidée (succès sync, webhooks, erreurs) | PARTIEL (`/supervision/fournisseurs`) | Oui | Haute | S |
| J5 | SLA des crons et des jobs | PARTIEL (exécutions) | Oui | Haute | S |
| J6 | Coûts d'infrastructure par tenant | ABSENT | Non collecté | Faible | L |
| J7 | Usage API par clé (requêtes, erreurs, quota) | PARTIEL (`dernierUsageLe`) | Oui | Moyenne | S |

### 3.11 Diffusion

| # | Capacité | État | Valeur | Effort |
|---|---|---|---|---|
| K1 | Export CSV/XLSX des stats affichées | ABSENT | Haute | S |
| K2 | Rapport PDF mensuel (hôte, propriétaire) | PARTIEL (relevé) | Haute | M |
| K3 | Envoi programmé du rapport (cron + préférences) | PARTIEL (relevés) | Haute | M |
| K4 | API `/api/v1/statistiques` | ABSENT | Moyenne | M |
| K5 | Webhook `rapport.pret` | ABSENT | Moyenne | S |
| K6 | Partage par lien tokenisé (lecture seule) | ABSENT | Moyenne | M |
| K7 | Tableau de bord personnalisable (widgets) | ABSENT | Faible | L |

---

## 4. Données à ajouter ou modifier

À faire **uniquement** quand l'indicateur est retenu : chaque colonne ajoutée doit avoir un consommateur identifié.

| Table | Ajout | Pourquoi | Backfill |
|---|---|---|---|
| `reservations` | `annulee_le` (timestamptz) | Taux d'annulation par cohorte, délai d'annulation | Impossible pour l'historique ; accepter `—` |
| `reservations` | `commission_canal_centimes` (int) | CA net par canal | Saisie manuelle ou import fournisseur |
| `reservations` | `frais_canal_centimes` (int) | Net réel | Idem |
| `reservations` | `canal_code` normalisé | Mix canal fiable (aujourd'hui `source` est libre) | Dériver de `source` |
| `tickets` | `closed_at` (timestamptz) | MTTR exact | `updated_at` pour l'historique |
| `logements` | `surface_m2` (int, nullable) | Coût/m², stats par surface | Saisie |
| `logements` | `date_mise_en_service` (date) | Ancienneté, amortissement | Saisie |
| `paiements_proprietaires` | `paye_le` (date) | Délai de paiement propriétaire | Saisie |
| `avis` | (rien) | Suffisant | — |
| `suivi_evenements` | (rien) | Suffisant pour le funnel | — |
| Nouvelle table | `statistiques_journalieres` (tenant, date, logement, canal, kpi, valeur) | Snapshots et perf à volume | Job de backfill |
| Nouvelle table | `objectifs_kpi` (tenant, période, kpi, cible) | Comparaison à l'objectif | Saisie |

> Règle : pas de migration « pour plus tard ». Si la donnée n'a pas d'écran qui la lit, elle n'est pas ajoutée.

---

## 5. Lots et tâches

### Lot 0 — Fiabiliser les définitions (prérequis)

**Objectif.** Une seule vérité avant d'ajouter des écrans.

| Tâche | Contenu | Recette |
|---|---|---|
| ST-01 | Écrire le dictionnaire de KPI (§1.2) dans `docs/` et le faire valider | Chaque KPI a une formule, une période, un dénominateur |
| ST-02 | Découper les séjours à la nuit et proratiser le CA sur la période | Un séjour 28/01 → 03/02 compte 4 nuits en janvier, 2 en février, CA proratisé |
| ST-03 | Exclure les nuits bloquées et les logements archivés du dénominateur | Occupation = nuits vendues / (nuits parc actif − blocages) |
| ST-04 | Supprimer le plafond à 100 % et afficher une anomalie au-delà | 103 % s'affiche en alerte, pas en 100 % |
| ST-05 | Unifier le parc de référence entre rapports et prévisions | Le même nombre de logements actifs sur les deux écrans |
| ST-06 | Unifier les rôles de la nav et des pages (`commercial`, `operateur`) | Un lien de nav ne mène jamais à un 403 et un rôle autorisé voit son écran |
| ST-07 | Tests de bords : cheval de mois, annulée, blocage, zone, logement archivé, mois en cours | Suite domaine verte, cas documentés |

**Charge : 3 à 5 jours.** Aucune migration. C'est le lot qui empêche de construire sur du sable.

### Lot 1 — Socle analytique

**Objectif.** Un moteur unique de séries, comparaisons et graphiques.

| Tâche | Contenu | Recette |
|---|---|---|
| ST-08 | `v2/src/domain/statistiques.ts` : périodes (jour/semaine/mois/trimestre/année/personnalisée), bornes, prorata, comparaison, variations | Domaine pur testé, aucun import SvelteKit/Drizzle |
| ST-09 | `StatistiquesRepository` + implémentation Drizzle : agrégats SQL `group by` par jour/mois, bornés, tenant + zone | Une requête par série, pas 12 |
| ST-10 | Composants natifs sans dépendance : `graphique-barres` (HTML), puis `graphique-ligne`, `heatmap-calendrier`, `carte-kpi-tendance` | SSR, `<title>` + `aria-label`, tableau de données en repli |
| ST-11 | Barre de période unifiée + comparaison (mois précédent, N-1, objectif) | Même barre sur tous les écrans de stats |
| ST-12 | `statistiques_journalieres` + job de consolidation nocturne (si volume > seuil) | Backfill et contrôle de cohérence avec le calcul à la volée |
| ST-13 | Cache court par tenant et invalidation à l'écriture | Pas de cache partagé sur une page de session |

**Charge : 8 à 12 jours.** Dépend du Lot 0.

### Lot 2 — Cockpit hôte

**Objectif.** Répondre en un écran aux questions de pilotage.

| Tâche | Contenu | Recette |
|---|---|---|
| ST-14 | Refonte `/hote/rapports` en onglets : Performance, Revenus, Demande, Exploitation, Qualité | Chaque onglet a une question en titre |
| ST-15 | Séries 12 mois : CA, occupation, ADR, RevPAR, séjours, annulations, avec comparaison N-1 | Graphique + tableau, valeurs identiques au SQL |
| ST-16 | Classement par logement et par zone : CA, occupation, ADR, RevPAR, net, contribution | Tri, filtre zone, drill-down vers le logement |
| ST-17 | Calendrier heatmap occupation × prix | Une case = une nuit, légende accessible |
| ST-18 | Mix canal enrichi : brut, commission, net, part directe, évolution | Chaque canal identifiable (Airbnb, Booking…) |
| ST-19 | `/hote` : mini-tendances 7/30 j, objectif du mois, pick-up | Le tableau de bord reste actionnable, pas un mur de chiffres |
| ST-20 | Alertes KPI : occupation sous seuil, marge négative, DSO, annulations en hausse | Seuils configurables, pas de faux positif sur données vides |

**Charge : 10 à 15 jours.** Dépend du Lot 1.

### Lot 3 — Demande et conversion

**Objectif.** Savoir où les voyageurs s'arrêtent et ce que rapportent les canaux.

| Tâche | Contenu | Recette |
|---|---|---|
| ST-21 | Funnel first-party : visite → vue logement → demande → réservation → paiement | Chaque étape a un dénominateur et un taux |
| ST-22 | Sources, UTM, campagnes : volume, conversion, CA attribué | Filtre période, comparaison |
| ST-23 | Pages les plus vues, sessions, consentement | Biais de consentement affiché |
| ST-24 | Paniers abandonnés : volume, valeur, taux de récupération par relance | Croise `relance-panier` et paiements |
| ST-25 | Promotions : utilisations, CA, remise moyenne, marge | Par code et par logement |
| ST-26 | Demandes de séjour : volume, qualification, conversion, délai de réponse | Statuts existants réutilisés |
| ST-27 | Conversion par logement et par canal | Drill-down vers la réservation |

**Charge : 8 à 12 jours.** Dépend du Lot 1.

### Lot 4 — Revenus, coûts et rentabilité

**Objectif.** Passer du CA au **net**, et du net à la décision.

| Tâche | Contenu | Recette |
|---|---|---|
| ST-28 | P&L par logement : hébergement + extras − commission − frais canal − ménage − entretien − dépenses − charges | Somme des lignes = total, testée |
| ST-29 | Marge et marge % par logement, seuil de rentabilité | Un logement à marge négative est signalé |
| ST-30 | Coût ménage par séjour et par nuit ; coût entretien et sinistres | Coût total / nuits vendues |
| ST-31 | Extras : taux d'attache, panier, marge, par logement et canal | Réutilise `previsions-revenus` |
| ST-32 | Encaissement : facturé vs encaissé, DSO, balance âgée, taux de recouvrement | Tranches 0-30/31-60/61-90/90+ |
| ST-33 | Efficacité des relances (avant/après) | Relances envoyées vs payées |
| ST-34 | Rapprochement : taux de matching, écarts, orphelines | Cohérent avec `/hote/compta/rapprochement` |
| ST-35 | Trésorerie prévisionnelle (échéances à venir) | Courbe 90 jours |

**Charge : 12 à 18 jours.** Dépend des Lots 0 et 1. C'est le lot le plus attendu par un propriétaire.

### Lot 5 — Exploitation et qualité

**Objectif.** Mesurer ce qui coûte cher et ce qui casse.

| Tâche | Contenu | Recette |
|---|---|---|
| ST-36 | Ménage : score, coût, durée, first-time-right, retards, par intervenant | Tendance 6 mois |
| ST-37 | Missions et preuves : délais, refus, resoumissions, charge par intervenant | Croise `score-intervenant` |
| ST-38 | Incidents : volume, MTTR, récurrence, coût, par type et logement | MTTR = clôture − création |
| ST-39 | Messagerie : volume, première réponse, SLA, escalades, fils sans réponse | Par canal |
| ST-40 | États des lieux : écarts, litiges, délais, photos | Par logement |
| ST-41 | Cautions : capture, retenues, litiges, délai de restitution | Taux de capture |
| ST-42 | Sinistres : fréquence, coût, indemnisation, délai | Coût net |
| ST-43 | Stocks : consommation, ruptures, rotation, coût par logement | Croise inventaire |
| ST-44 | Objets trouvés et accès/serrures : volume, restitution, échecs | Faible priorité |
| ST-45 | Box HA : uptime, commandes, latence, erreurs | Réutilise la supervision |

**Charge : 12 à 18 jours.** Dépend des Lots 0 et 1.

### Lot 6 — Avis, fiscalité et conformité

| Tâche | Contenu | Recette |
|---|---|---|
| ST-46 | Avis : tendance, distribution, taux et délai de réponse, par logement et source | Courbe 12 mois |
| ST-47 | Questionnaires : tendance et par critère | Moyennes existantes réutilisées |
| ST-48 | Fiches police : complétude, nationalités, délais | Taux de fiches complètes |
| ST-49 | Conformité annonces : taux, obligations manquantes, échéances | Cohérent avec FR-084/085 |
| ST-50 | Taxe de séjour : collectée, attendue, reversée, écart | Écart expliqué |
| ST-51 | RGPD et audit : demandes, purges, actions par famille | Registres existants |

**Charge : 8 à 12 jours.**

### Lot 7 — Propriétaires et supervision

| Tâche | Contenu | Recette |
|---|---|---|
| ST-52 | Portail propriétaire : tendance 12 mois, net, rendement, vacance, comparaison | Un propriétaire ne voit que ses logements |
| ST-53 | Relevés : envois, erreurs, délais, consultation | `envois_releves` exploité |
| ST-54 | Projection du net propriétaire | Réutilise les prévisions |
| ST-55 | Supervision : GMV, tenants actifs, adoption modules, santé OTA, SLA crons | Vue cross-tenant réservée au super-admin |
| ST-56 | Usage API par clé | Dernière utilisation, volume, erreurs |

**Charge : 8 à 12 jours.**

### Lot 8 — Diffusion

| Tâche | Contenu | Recette |
|---|---|---|
| ST-57 | Export CSV/XLSX/PDF des stats affichées | Même filtre que l'écran |
| ST-58 | Rapport mensuel PDF (hôte, propriétaire) | Reprend les KPI du cockpit |
| ST-59 | Envoi programmé (cron + préférences) | Réutilise `cron/releves` |
| ST-60 | API `/api/v1/statistiques` + OpenAPI + scopes + quotas | Réponse paginée, bornée |
| ST-61 | Webhook `rapport.pret` | Signé, idempotent |
| ST-62 | Partage par lien tokenisé | Lecture seule, expiration |

**Charge : 8 à 12 jours.**

---

## 6. Séquencement recommandé

| Rang | Lot | Pourquoi d'abord | Charge | Dépend de |
|---|---|---|---|---|
| 1 | Lot 0 | Sans définitions justes, tout le reste est faux | 3–5 j | — |
| 2 | Lot 1 | Un seul moteur évite de recoder 20 fois | 8–12 j | Lot 0 |
| 3 | Lot 2 | Le cockpit hôte est la vitrine du produit | 10–15 j | Lot 1 |
| 4 | Lot 4 | Le net et le P&L justifient l'abonnement | 12–18 j | Lots 0–1 |
| 5 | Lot 3 | La conversion directe est le levier commercial | 8–12 j | Lot 1 |
| 6 | Lot 5 | L'exploitation coûte cher ; la mesurer la réduit | 12–18 j | Lots 0–1 |
| 7 | Lot 6 | Avis et conformité sont des exigences, pas du confort | 8–12 j | Lot 1 |
| 8 | Lot 7 | Propriétaires et supervision complètent le modèle | 8–12 j | Lots 2, 4 |
| 9 | Lot 8 | La diffusion multiplie la valeur des lots précédents | 8–12 j | Lots 2–7 |

**Total indicatif : 75 à 115 jours-homme**, hors migrations lourdes (commission OTA, snapshots).

### 6.1 Quick wins (moins d'une journée chacun, sans migration)

1. Comparaison mois précédent / N-1 sur `/hote/rapports` avec `comparerRevPar`.
2. Série 12 mois en réutilisant `listerReservationsPeriode` (une requête `group by`).
3. ADR, RevPAR et occupation **par logement** dans le tableau existant.
4. Taux d'annulation et durée moyenne (statut et dates déjà chargés).
5. Lead time moyen (via `createdAt`).
6. Distribution des notes et taux de réponse dans `/hote/avis`.
7. Coût ménage par séjour (via `menages.reservationId`).
8. Balance âgée des impayés (via `echeances_paiement`).
9. MTTR approximé des tickets (`updatedAt − createdAt`).
10. Taux de capture et retenues des cautions (champs déjà présents).
11. Coût total des sinistres (champs déjà présents).
12. Taux de fiches police complètes (statuts déjà présents).
13. Statut des envois de relevés (`envois_releves`).
14. Totaux de sinistres et de cautions dans une carte KPI (aujourd'hui absents).

---

## 7. Règles d'implémentation

### 7.1 Architecture

```
domain/statistiques.ts          calculs purs, testés, sans I/O
application/ports/statistiques-repository.ts   interface des agrégats
infrastructure/db/repositories/statistiques-repository.ts   SQL Drizzle
routes/hote/...                  écrans, filtres, i18n
lib/components/ui/graphique-*    SVG accessibles
```

- **Aucun calcul métier dans un `+page.server.ts`** au-delà de l'assemblage.
- **Un seul repository d'agrégats** ; les repositories métier existants ne gagnent pas de méthodes de stats.
- **Aucune nouvelle dépendance de graphique** : SVG natif, SSR, léger. Si une lib est ajoutée plus tard, elle doit être SSR-compatible et accessible.

### 7.2 Périmètre, zone et RLS

- Chaque requête d'agrégat prend `tenantId` et, si présent, `zoneId`.
- Chaque écran applique `perimetreDeSession` + `filtrerParPerimetre` (ou l'équivalent SQL) avant d'afficher.
- Un compte restreint ne doit jamais voir un total calculé sur tout le tenant.
- Les tests doivent couvrir : propriétaire, opérateur, comptable, zone, aperçu.

### 7.3 Performance

- Fenêtres bornées (12 mois par défaut, 36 au maximum) ; pagination sur les listes.
- Agrégats `group by` en SQL, index existants réutilisés (`tenant_debut`, `tenant_date`).
- Pas de `N+1` : une requête par série, pas une par logement.
- Snapshots uniquement si le volume le justifie ; sinon calcul à la volée avec cache court.
- Les pages de stats sont des pages de session : `private, no-store` (jamais de cache partagé).

### 7.4 i18n et formats

- Tous les libellés dans les fichiers `i18n-*.ts`, 5 langues (`fr`, `en`, `it`, `es`, `de`).
- Dates et nombres via `Intl`, locale de la requête.
- Montants en euros formatés par `formaterEuros`, jamais de concaténation manuelle.
- Les libellés de KPI doivent tenir sur une carte mobile (tester à 360 px).

### 7.5 Accessibilité

- Chaque graphique a un titre, un résumé textuel et un tableau de données associé.
- Pas de couleur seule pour distinguer les séries ; motifs ou libellés.
- Contraste conforme, navigation clavier, `aria-label` sur les régions.
- Les états vides expliquent **pourquoi** il n'y a pas de données et **quoi faire**.

### 7.6 Tests

- Domaine : un test par formule + cas bords (période vide, division par zéro, cheval de mois, annulée, blocage).
- Repository : test d'intégration avec un jeu de données minimal, contrôle des bornes et du périmètre.
- Écran : test de route avec fakes, vérification des libellés et des états vides.
- E2E : un parcours représentatif par lot (rapports, prévisions, propriétaire).
- Aucun test ne doit dépendre de la date du jour : injecter `maintenant`.

### 7.7 RGPD et mesure

- Pas de nouvel identifiant visiteur ; réutiliser `lcd_visiteur` et le consentement existant.
- Pas de donnée personnelle dans les séries agrégées ; les nationalités restent agrégées.
- Purge des événements de suivi : 13 mois (déjà en place) ; les snapshots agrégés peuvent être conservés plus longtemps car non identifiants.
- Aucun envoi de données vers un tiers sans consentement explicite.

---

## 8. Recette globale

Un lot est « fait » lorsque :

1. le chiffre affiché est **recalculé** par un test de bout en bout sur un jeu connu ;
2. le même chiffre est identique sur deux écrans qui l'affichent ;
3. l'écran fonctionne sans JavaScript (formulaires natifs, SSR) ;
4. les 5 langues sont remplies ;
5. un compte restreint et une zone donnent le bon sous-ensemble ;
6. les états vides et les erreurs sont explicites ;
7. la page reste sous le budget de performance (pas de chargement complet d'historique) ;
8. l'export, s'il existe, redonne exactement les mêmes valeurs que l'écran.

---

## 9. Hors périmètre assumé

| Sujet | Décision | Raison |
|---|---|---|
| Benchmark de marché (AirDNA, prix concurrents) | Ne pas faire | Donnée payante externe, aucune source fiable intégrée |
| Attribution publicitaire multi-touch | Ne pas faire | Consentement et volume insuffisants ; rester first-party |
| Prédiction ML (annulation, prix optimal) | Reporter | Pas assez d'historique ; les règles déterministes existent |
| Analyse de sentiment des avis | Reporter | Coût/benefit faible pour un parc de quelques dizaines de biens |
| Stats par m² | Conditionnel | Pas de champ surface ; ne l'ajouter que si le métier le demande |
| Temps réel (websocket) | Ne pas faire | Les pages SSR et le rafraîchissement à la demande suffisent |
| Analytics tiers obligatoires | Ne pas faire | Choix first-party (FR-071), consentement explicite |
| Tableau de bord personnalisable | Reporter | Utile seulement quand il y aura beaucoup de widgets |

---

## 10. Prochaine action

1. Valider ce plan et le dictionnaire de KPI (§1.2).
2. Ouvrir une spec `specs/010-statistiques/` (spec, plan, tasks) sur le modèle des specs 006 et 009.
3. Exécuter le **Lot 0** avant tout nouvel écran.
4. Livrer ensuite le **Lot 1**, puis un premier cockpit hôte (Lot 2) avec 12 mois, comparaison N-1 et P&L par logement.

## 11. Journal d'exécution

### 2026-12-06 — Lot 0 et socle du Lot 1

| Élément | État | Fichier |
|---|---|---|
| Domaine de périodes, prorata, occupation, séries, comparaisons | Fait | `v2/src/domain/statistiques.ts` |
| Tests du domaine (30 cas : cheval de mois, blocages, annulations, dépassement, séries, périodes, N-1) | Fait | `v2/tests/domain/statistiques.test.ts` |
| CA proratisé dans le relevé propriétaire | Fait | `v2/src/domain/releve-proprietaire.ts` |
| Ancien `calculerAggregats` (plafonné à 100 %, sans blocage) retiré | Fait | `v2/src/domain/releve-proprietaire.ts` |
| Blocages retirés du disponible des prévisions | Fait | `v2/src/domain/previsions-revenus.ts`, `/hote/previsions` |
| Parc de référence unifié : logements actifs du périmètre | Fait | `/hote/rapports`, `/hote/previsions` |
| `/hote/rapports` : 12 mois, comparaison période précédente, séjours, durée, lead time, par logement (nuits, occupation, ADR, RevPAR) | Fait | `v2/src/routes/hote/rapports/+page.server.ts`, `+page.svelte` |
| Graphique à barres accessible, sans dépendance | Fait | `v2/src/lib/components/ui/graphique-barres.svelte` |
| Libellés 5 langues | Fait | `v2/src/lib/i18n-rapports.ts` |
| Rôles `operateur` alignés sur Rapports et Prévisions | Fait | `v2/src/lib/navigation/navigation-staff.ts` |
| `createdAt` exposé par le port de rapports (lead time) | Fait | `v2/src/application/ports/rapports-repository.ts`, dépôt Drizzle |

**Choix d'architecture.** Pas de `StatistiquesRepository` séparé : `RapportsRepository` reste le port unique d'agrégats (il porte déjà les réservations de période et les mandats), et `DrizzleBlocageRepository` fournit les blocages. Créer un second port aurait dupliqué les mêmes lectures.

**Vérifications.** 30 tests `statistiques` verts, dont les périodes et N-1 ; tests de domaine ciblés et test de période d'export verts ; `svelte-check` sans erreur sur les fichiers modifiés.

**Reste du Lot 0.** Les migrations de données (§4) ne sont pas commencées : commission OTA par réservation, `annulee_le`, `closed_at` des tickets. Le P&L complet (ménage, dépenses) reste le Lot 4.

### 2026-12-06 — Sélecteur de période et exports

| Élément | État | Fichier |
|---|---|---|
| Périodes mois / trimestre / année / personnalisée, fin incluse | Fait | `v2/src/domain/statistiques.ts` (`bornesPeriode`, `decalerPeriode`) |
| Période précédente de même type (ou de même durée) | Fait | `v2/src/domain/statistiques.ts` (`periodePrecedente`) |
| Comparaison N-1 : même période l'an dernier | Fait | `v2/src/domain/statistiques.ts` (`periodeNMoins1`, `periodeComparaison`) |
| Sélecteur et formulaire de dates sans JavaScript | Fait | `v2/src/routes/hote/rapports/+page.svelte` |
| Taux d’occupation à date, mois en cours seulement | Fait | `/hote/rapports` (`indicateursADate`) |
| Comparaison KPI au choix : période précédente ou N-1 | Fait | `/hote/rapports` |
| Exports CSV sur une période `debut`/`fin`, `mois` conservé | Fait | `v2/src/lib/server/periode-export.ts` + 4 routes d'export |
| Tests de période d'export | Fait | `v2/tests/lib/server/periode-export.test.ts` |

**Catalogues.** La refonte i18n concurrente (spec 010) a déplacé les libellés dans `v2/src/lib/i18n/catalogues/staff/<locale>.ts` ; les champs de période et de comparaison y sont présents dans les cinq langues.

**Bornes.** Une période personnalisée est limitée à 366 jours ; au-delà, l'écran retombe sur le mois courant pour éviter de charger plusieurs années de réservations.

**Lot 1.** Sélecteur de période, comparaison N-1, cache borné et snapshots journaliers livrés.

### 2026-12-06 — Lot 2 : cockpit hôte

| Élément | État | Fichier |
|---|---|---|
| Onglets Performance / Revenus / Demande / Exploitation | Fait | `/hote/rapports` |
| Classement par logement (rang, part du CA, net) | Fait | `v2/src/routes/hote/rapports/+page.server.ts`, `+page.svelte` |
| Agrégats par zone (logements, séjours, nuits, occupation, CA, part, net) | Fait | idem |
| Calendrier d'occupation, une case par nuit, dépassement visible | Fait | `v2/src/lib/components/ui/heatmap-occupation.svelte` |
| Onglet Demande : visiteurs, pages, demandes, conversions, revenu attribué, durée de séjour, annulations | Fait | `/hote/rapports` |
| Onglet Exploitation : incidents ouverts/urgents, tickets, délai de clôture, messages non lus, départs non confirmés | Fait | `/hote/rapports` |
| `resume` du suivi borné à la période | Fait | `v2/src/application/ports/suivi.ts`, dépôt |
| `departConfirmeLe` exposé par le port de rapports | Fait | `v2/src/application/ports/rapports-repository.ts` |

**Nouveaux calculs testés.** `occupationParJour` et `compterParTranche` (durée de séjour) dans `domain/statistiques.ts`, 33 tests de domaine verts.

### 2026-12-06 — Lots 3 à 8

| Lot | Livré | Reste |
|---|---|---|
| 3 — Demande | Entonnoir par sessions, pages les plus vues, campagnes UTM, demandes de séjour, promotions, durée de séjour, délai de réservation, taille des groupes, annulations par canal, clients récurrents, LTV simple et part du CA récurrent, panier moyen par voyageur, paniers payés et récupération, pick-up 7 jours | — |
| 4 — Rentabilité | P&L par logement (ménage, dépenses, entretien, sinistres), coût/nuit, seuil de rentabilité, facturé vs encaissé, DSO, balance âgée, commission OTA et frais canal, CA net par canal, TRevPAR, taux d’attache et panier extras, trésorerie à 90 jours, relances, taux de rapprochement bancaire | — |
| 5 — Exploitation | Incidents, tickets, MTTR, messages (volume, taux de réponse, délai de première réponse), départs, ménages (coût, score, checklist complète, retards vs arrivée), accès serrure (codes actifs, expirés, révoqués, à renouveler), cautions, sinistres, états des lieux, stocks, entretiens, objets trouvés, détail ménage par logement, missions (volume, terminées, preuves refusées, durée réelle vs prévue) et scores par intervenant | — |
| 6 — Qualité | Avis (note, distribution, réponse, tendance 12 mois, note par logement et source), fiches police (volume, vérification, nationalités, couverture des séjours), taxe de séjour collectée vs attendue et écart, qualité des annonces, registre RGPD/audit, tendance des questionnaires | — |
| 7 — Propriétaires | Tendance 12 mois du net propriétaire ; occupation, vacance, rendement net et net par nuit ; projection du net à 6 mois ; contestation et résolution des litiges de relevé ; supervision : réservations et GMV 30 j, modules actifs ; délai moyen de paiement ; envois et consultation des relevés | — |
| 8 — Diffusion | Export CSV, rapport PDF, cron mensuel d’envoi, API v1 statistiques + historique, partage public par lien tokenisé (30 jours) | — |

**Tests.** 36 tests `statistiques` verts ; tests ciblés PDF, cache, exports, zones et API verts. Suite complète : 669 fichiers, 4690 tests réussis, 5 ignorés. `drizzle-kit check` : migrations valides. `svelte-check` : 0 erreur. Les migrations 0142 à 0144 ont été appliquées par `npm run db:migrate` avant la vérification runtime.

### 2026-12-06 — Suites

- Comparaison N-1 et période personnalisée : livrées.
- Cache mémoire borné livré (`lib/server/cache-statistiques.ts`) ; snapshots journaliers livrés (table `statistiques_snapshots`, cron et API d’historique).
- Rapport PDF et cron mensuel livrés.
- Commission OTA : colonnes `commission_canal_centimes` / `frais_canal_centimes` (migration 0142), reprises dans le P&L, le CSV et le PDF ; saisie par `POST /api/reservations/commission`.
- Supervision : modules actifs/fermés par tenant ; détail ménage par logement, missions (volume, terminées, preuves refusées, durée réelle vs prévue) et scores par intervenant livrés.







**Migrations appliquées le 2026-12-06** : `npm run db:migrate` a créé les colonnes de commission OTA et les tables `partages_rapports` et `statistiques_snapshots`. `npm run build` passe (avertissement de taille de chunk, non bloquant).

### 2026-12-06 — Lot 6 terminé : qualité, RGPD/audit, questionnaires

| Élément | État | Fichier |
|---|---|---|
| Score par annonce : 9 mentions, DPE/GES, numéro d’enregistrement, annonces complètes | Fait | `v2/src/domain/qualite-exploitation.ts`, `/hote/rapports` |
| Mentions les plus absentes, 12 annonces les plus incomplètes | Fait | idem |
| Registre RGPD : traitements actifs, documentés, couverture, traitements incomplets | Fait | `v2/src/domain/rgpd.ts`, `/hote/rapports` |
| Audit : événements de la période, événements RGPD, activité par famille | Fait | `v2/src/infrastructure/db/repositories/audit-repository.ts` (`compterParFamille`) |
| Questionnaires : réponses, note moyenne, moyenne par critère, tendance 12 mois | Fait | `v2/src/domain/qualite-exploitation.ts`, `/hote/rapports` |
| Filtrage par périmètre et zone des annonces/questionnaires | Fait | `+page.server.ts` (via `idsLogements`) |
| Tests du résumé d’annonces et de la série mensuelle | Fait | `v2/tests/domain/qualite-exploitation.test.ts` |

**Données.** Les annonces sont lues depuis `annonces_conformite`, le registre depuis `rgpd_registres`, les événements depuis `audit_logs` et les réponses depuis `questionnaires`. Le registre et l’audit restent à l’échelle de l’espace, car ces tables ne portent pas de zone ; les annonces et questionnaires suivent le filtre de zone et le périmètre du compte.

**KPI du dictionnaire complétés.** TRevPAR = (CA hébergement + extras confirmés) / nuits disponibles ; DSO = encours échu × jours de la période / facturé ; taux d’attache = séjours de la période avec au moins un extra confirmé / séjours ; panier extras = CA extras / séjours avec extra. Les extras viennent de `commandes_extras` aux statuts `confirmee` et `livree`.

**Pick-up 7 jours.** Réservations non annulées créées du J-7 au J (jours de Paris) pour une arrivée dans les 30 prochains jours, avec CA et variation par rapport aux 7 jours précédents (J-14 à J-7). C’est un indicateur de rythme à date, pas une comparaison à un snapshot J-7 : l’historique de réservations ne permet pas de reconstituer l’état exact du carnet à cette date.

**Deuxième vague du dictionnaire.** Seuil de rentabilité = charges fixes / (ADR − coût variable par nuit), en nuits puis en taux d’occupation ; `null` si l’ADR ne couvre pas le coût variable. Le P&L par logement déduit désormais l’entretien et le coût net des sinistres (estimé − indemnisé). Taux de blocage = nuits uniques bloquées / nuits du parc, avec ventilation par motif (motif libre, import OTA sinon). Taxe de séjour attendue = tarif × nuit × voyageur sur les séjours dont l’arrivée tombe dans la période, plafonnée si paramétrée ; l’écart est la collectée moins l’attendue, `—` si aucun tarif n’est configuré.

**Dérive de schéma locale.** La page a d’abord échoué sur `reservations.langue`, absente de la base locale alors que la migration `0146_reservations_langue.sql` existe. La colonne a été ajoutée avec le SQL additif de cette migration pour poursuivre la vérification ; la migration 0145 (inbox canaux), non liée, n’a pas été touchée. Le même écart existait pour `users.langue` et `factures.langue` (migration `0147_langue_documents.sql`) : connexion en 500 tant que la colonne manquait. Les deux colonnes ont été ajoutées avec le SQL additif de la 0147. Ces trois colonnes sont déjà dans le journal Drizzle : `npm run db:migrate` les appliquera sur une base neuve.

### 2026-12-07 — Lot 7 : portail propriétaire

| Élément | État | Fichier |
|---|---|---|
| Occupation et vacance par logement, à la période affichée | Fait | `v2/src/domain/proprietaire-stats.ts`, `/proprio` |
| Rendement net (net / CA) et net par nuit | Fait | idem |
| Projection du net à 6 mois, réservations connues uniquement | Fait | `v2/src/domain/proprietaire-stats.ts` (`agregerProjectionNet`) + `calculerPrevisionsRevenus` |
| CA et séjours cohérents avec le P&L (statuts comptés, prorata des nuits) | Fait | `v2/src/routes/proprio/+page.server.ts` |
| Rôle effectif en aperçu pour le drapeau propriétaire | Fait | idem (`lireApercu`) |

**Choix de calcul.** La projection ne suppose aucun remplissage futur : elle reprend les réservations confirmées de la fenêtre à 6 mois, proratisées par les prévisions hôte, puis applique à chaque logement le taux de commission et les charges de son mandat. Une projection à un taux moyen mélangerait des mandats différents.

**Correction trouvée en vérifiant.** La projection réutilisait d'abord la série bornée au mois affiché, ce qui la vidait quand les séjours confirmés étaient plus loin. Elle charge désormais sa propre fenêtre. Le CA de tête et le nombre de séjours suivaient une autre règle que les lignes (annulées seules exclues, sans prorata) : ils utilisent maintenant `statutCompteDansStatistiques` et `montantProratise`.

**Limite connue.** Les rôles d'aperçu sont `admin`, `hôte` et `comptable` ; un propriétaire ne peut pas être prévisualisé, donc la vue propriétaire a été vérifiée par le calcul et les tests de domaine, pas à l'écran.

### 2026-12-10 — Ménages : checklist et retards (G2/G3)

| Élément | État | Fichier |
|---|---|---|
| Checklist complète : ménage marqué fait et toutes les tâches cochées | Fait | `v2/src/domain/menage.ts` (`analyserMenagesArrivees`) |
| Retards : ménage après le jour d’arrivée, jour d’arrivée exclu du retard | Fait | idem |
| Chargement des ménages avec leurs tâches en deux requêtes bornées | Fait | `menages-repository.ts` (`listerParPeriodeAvecTaches`) |
| KPI et table des 10 ménages en retard dans Exploitation | Fait | `/hote/rapports` |

**Choix.** La checklist complète est le seul proxy disponible du « validé du premier coup » : les retouches ne sont pas historisées. Un ménage daté du jour d’arrivée n’est pas compté en retard ; seul un ménage après ce jour l’est. Sans réservation liée, le ménage est exclu du taux de retard mais reste dans le taux de checklist.

**Validation tardive non bloquante.** Le passage à « fait » n’est jamais refusé. `fait_le` enregistre l’heure réelle et `probleme` conserve un texte explicite si la date prévue est dépassée ou si le voyageur suivant est déjà arrivé. L’écran ménage affiche ce problème et invite à corriger ; les rapports comptent les ménages avec problème. Migration 0149.

**Vérification.** Recette 2026 : 19 ménages, 19 checklists complètes (100 %), 0 retard, taux de retard `—` faute de ménage rattaché à une réservation. Un ménage de test daté de la veille a été validé via l’action HTTP : `fait_le` enregistré, problème « validé le 2026-12-10 après la date prévue du 2026-12-09 » affiché, puis supprimé. `svelte-check` 0 erreur ; suite complète : 669 fichiers, 4690 tests réussis, 5 ignorés ; build passe.

### 2026-12-10 — Alertes de seuils KPI (A9)

| Élément | État | Fichier |
|---|---|---|
| Occupation sous 40 %, DSO au-delà de 60 j, annulations au-delà de 20 % | Fait | `v2/src/domain/alertes-releve.ts` (`construireAlertesKpi`) |
| Seuils par défaut, aucun faux positif si l’indicateur est `null` | Fait | idem (`SEUILS_ALERTES_KPI`) |
| Fusion avec les alertes impayés et marges négatives | Fait | `/hote/rapports` |

**Vérification.** Sur la recette, l’alerte « Taux d’occupation à 0 %, sous le seuil de 40 % » s’affiche ; DSO et annulations restent sous leurs seuils. Deux tests de domaine couvrent les déclenchements et l’absence de données.

### 2026-12-10 — Missions et preuves (G4)

| Élément | État | Fichier |
|---|---|---|
| Volume, statuts, preuves refusées et taux de refus | Fait | `v2/src/domain/mission-stats.ts` (`resumerMissions`) |
| Durée réelle moyenne et écart moyen réel − prévu | Fait | idem, via `domain/pointage.ts` |
| KPI dans Exploitation | Fait | `/hote/rapports` |
| Libellés traduits dans les 18 langues | Fait | `src/lib/i18n/catalogues/staff/*.ts` |

**Vérification.** Section rendue sur la recette : 53 interventions, 18 terminées, 0 preuve refusée, taux `—`; durée réelle moyenne 0 min et écart −120 min, cohérents avec des pointages de test sans durée. Tests de domaine ajoutés sur statuts, preuves et durées.

### 2026-12-10 — Fidélisation et LTV simple (E2)

| Élément | État | Fichier |
|---|---|---|
| Clients identifiés par e-mail, récurrence, CA total et CA récurrent | Fait | `v2/src/domain/fidelisation.ts` (`resumerFidelisation`) |
| LTV moyenne, LTV des récurrents, part du CA récurrent | Fait | idem + KPI dans Demande |
| Libellés traduits dans les 18 langues | Fait | `src/lib/i18n/catalogues/staff/*.ts` |

**Vérification.** KPI rendus sur la recette ; ils affichent `—` car la période ne contient aucun séjour compté avec e-mail, ce qui est cohérent. Deux tests de domaine couvrent le calcul et l’absence de client identifiable.

### 2026-12-10 — Panier moyen par voyageur (E5)

| Élément | État | Fichier |
|---|---|---|
| CA des séjours arrivés dans la période / total de voyageurs | Fait | `v2/src/domain/statistiques.ts` (`panierMoyenParVoyageur`) |
| KPI dans l’onglet Demande | Fait | `/hote/rapports` |
| Libellé traduit dans les 18 langues | Fait | `src/lib/i18n/catalogues/staff/*.ts` |

**Vérification.** KPI rendu sur la recette ; il affiche `—` car la période ne contient que des brouillons, ce qui est le comportement attendu. Deux tests de domaine couvrent le calcul et l’absence de voyageur.

### 2026-12-10 — Avis par logement et source (F5)

| Élément | État | Fichier |
|---|---|---|
| Moyenne, volume et taux de réponse par logement et plateforme | Fait | `v2/src/domain/avis.ts` (`moyennesParLogementSource`) |
| Table dans l’onglet Exploitation | Fait | `/hote/rapports` |
| Libellé traduit dans les 18 langues du catalogue | Fait | `src/lib/i18n/catalogues/staff/*.ts` |

**Vérification.** Table rendue sur la recette : lignes Direct/Booking par logement, note `4 / 5`, taux de réponse 0 % ou 100 % selon les avis. Test de domaine ajouté sur le regroupement et le taux de réponse.

### 2026-12-10 — Accès et serrures (G14)

| Élément | État | Fichier |
|---|---|---|
| Codes actifs, à venir, expirés, révoqués et à renouveler sous 24 h | Fait | `v2/src/domain/acces-serrure.ts` (`resumerAccesSerrures`) |
| Taux de révocation et détail par logement | Fait | idem + `/hote/rapports` |
| Lecture tenant unique des accès | Fait | `guides-repository.ts` (`listerParTenant`) |

**Vérification.** Section « Accès et serrures » rendue dans Exploitation ; la recette n’a aucun code, donc les KPI sont à 0 et le taux à `—`. Tests de domaine ajoutés (actif / à venir / expiré / révoqué / renouvellement).

### 2026-12-10 — Signalement de problème par tout intervenant

| Élément | État | Fichier |
|---|---|---|
| Formulaire « Signaler un problème » sur chaque mission attribuée | Fait | `/presta` (`?/signaler`) |
| Même signalement depuis une fiche ménage, sans passer par l’espace prestataire | Fait | `/hote/menage/[id]` (`?/signaler`) |
| Ticket créé avec logement, réservation liée, priorité, auteur et message | Fait | `CreerTicket` + `DrizzleTicketRepository` |
| Contrôle : un prestataire ne signale que sur une mission qui lui est attribuée | Fait | `/presta/+page.server.ts` |
| Audit et événement `ticket.created` | Fait | `ticket.creer`, `emettreEvenement` |

**Parcours vérifié.** Mission de test assignée, formulaire rendu sur `/presta`, signalement HTTP créé avec logement `95836f06…`, priorité haute et message enregistré. Même vérification depuis une fiche ménage : ticket « Porte qui grince » rattaché au logement et à la réservation. Tickets et données de test supprimés ensuite. Trois tests couvrent l’espace prestataire, deux la fiche ménage.

**Tests.** Suite complète : 669 fichiers, 4690 tests réussis, 5 ignorés ; `svelte-check` 0 erreur ; build passe.

### 2026-12-10 — Litiges de relevé (I7)

| Élément | État | Fichier |
|---|---|---|
| Table `litiges_releves`, une contestation par relevé, RLS et grants | Fait | `v2/drizzle/0148_litiges_releves.sql`, `schema.ts` |
| Domaine : motifs, statuts, validation, résumé (taux, ouverts, délai) | Fait | `v2/src/domain/litige-releve.ts` |
| Dépôt : créer, lister par propriétaire/tenant, résoudre | Fait | `v2/src/infrastructure/db/repositories/litiges-releves-repository.ts` |
| Propriétaire : contester un relevé archivé, suivre la décision | Fait | `/proprio/releves` (action `contester`) |
| Staff : résoudre accepté/refusé, KPI total/ouverts/taux/délai | Fait | `/hote/proprietaires` (action `resoudreLitige`) |
| Journal d’audit des deux transitions | Fait | `releve.contester`, `releve.litige.resoudre` |

**Vérification.** Un litige de test a été créé sur un relevé réel, résolu par l’action HTTP staff (`POST /hote/proprietaires?/resoudreLitige`) puis supprimé : la base est revenue à 0 litige. La section staff affichait Total 1, Ouverts 0, Délai 0 j avant nettoyage. Migration 0145 à 0148 appliquées sur la base locale (le conteneur `v2-postgres-1` avait été arrêté, puis relancé).

**Tests.** 5 tests de domaine sur la validation et le résumé des litiges, 3 tests de l’action propriétaire (propriété du relevé, création, description vide) ; typecheck 0 erreur ; suite complète : 669 fichiers, 4690 tests réussis, 5 ignorés ; `npm run build` passe.

### 2026-12-06 — Vérification runtime

- Serveur local `:4173`, connexion avec le compte admin seedé, `/hote/rapports` répond 200.
- Les quatre onglets rendent leurs blocs avec les données réelles du tenant de recette : performance (KPI, série 12 mois, occupation par jour, recommandations, alertes, classement), revenus (mix canal, P&L par logement avec commission OTA/frais/dépenses/net), demande (entonnoir, tranches, paniers, canaux), exploitation (incidents, messages, ménages, cautions, avis, police, sinistres, stocks, intervenants).
- Les trois blocs qualité sont présents dans Exploitation : annonces (score, complétude, mentions absentes), RGPD/audit (couverture, traitements, événements par famille) et questionnaires (réponses, moyenne, critères, tendance 12 mois).
- TRevPAR apparaît dans Performance ; DSO, CA extras, taux d’attache et panier extras dans Revenus. Valeurs de recette vérifiées : TRevPAR 0,00 €, DSO 31,6 jours, extras 0,00 € sur la période sans commande confirmée.
- Pick-up 7 jours dans Demande : 0 réservation, 0,00 € de CA, +0 par rapport aux 7 jours précédents sur la recette.
- Nuits bloquées et taux de blocage dans Performance (0 sur la recette, donc pas de tableau par motif) ; seuil de rentabilité par logement dans Revenus ; taxe attendue et écart dans Exploitation (0,00 € attendu, 316,00 € collectés sur 2026).
- Occupation à date : la carte n’apparaît que si la période contient le jour courant (décembre : 0 nuit / 6 636 nuits ; novembre, passé : absente).
- Périodes `mois`, `trimestre`, `année` et `personnalisée` vérifiées, ainsi que les comparaisons période précédente et N-1. Une personnalisée de plus de 366 jours retombe sur le mois courant, comme prévu.
- Exports : CSV statistiques 200 avec en-tête complet (dont commission OTA, frais canal, net, coût/nuit) ; PDF 200 de type `%PDF-1.7`.
- Partage : création d’un lien, redirection propre, page publique 200 en lecture seule avec expiration à 30 jours. Un token inconnu répond 404.
- Correction : le POST `?/partager` perdait l’onglet, la période et la zone ; le formulaire transmet désormais ces champs cachés et la redirection ne contient plus le paramètre technique `%2Fpartager`.
- `svelte-check` : 0 erreur, 0 avertissement. Les deux avertissements `tabindex` du graphique à barres sont justifiés par le défilement clavier et marqués `svelte-ignore`.
- Tests ciblés rapports/statistiques : 8 fichiers, 116 tests réussis (dont 4 tests de la reconstruction d’URL de retour après partage).
- Tests qualité : 2 tests de domaine (annonces et série mensuelle) ; tests ajoutés pour le seuil de rentabilité, les blocages, le P&L entretien/sinistres et les indicateurs propriétaire. Suite complète : 669 fichiers, 4690 tests réussis, 5 ignorés. `npm run build` passe (seul l’avertissement de taille de chunk subsiste).
- Corrections hors périmètre statistiques rencontrées en route : typage du mock `web-push` (propriétés VAPID optionnelles) et garde `bonjour()` sur un nom de facture `null` pour les factures anciennes.
