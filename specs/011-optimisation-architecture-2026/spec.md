# Feature Specification: Optimisation de l'architecture, fiabilité et conformité 2026

```text
Statut : BROUILLON — à valider avant exécution
Propriétaire : produit + exploitation
Dernière vérification : 2026-12-11
Remplace / remplacé par : —
Source de vérité : specs/011-optimisation-architecture-2026/spec.md
```

**Feature Branch**: `011-optimisation-architecture-2026`

**Created**: 2026-12-11

**Status**: Draft — 6 histoires priorisées ; la mise en production (005) reste le chemin critique pour le provisionnement, 011 durcit l'architecture et la conformité 2026 avant et après la bascule

**Input**: Demande du 2026-12-11 : « tout ce que tu recommandes, un plan Spec Kit ». Sources : diagnostic Archify du 2026-12-11 sur `v2/src` (`.archify/code-analysis-src-20261211/`, 237 constats : 1 erreur, 72 avertissements, 164 infos), diagramme d'architecture `.archify/architecture-lcd-v2-20261211-110412/`, `docs/registres/etat-reel.md` (vérifié 2026-12-05), `v2/package.json`, `v2/compose.prod.yml`, ADR-06 (VPS) et ADR-07 (Northflank pilote), `specs/005-mise-en-production/tasks.md`, décision utilisateur du 2026-12-11 : facturation électronique intégrée au SaaS, sans plateforme agréée externe.

## 1. Contexte et problème

La stack V2 est actuelle fin 2026 et n'est pas le problème : SvelteKit 3 + Svelte 5, Vite 8, Tailwind 4, Drizzle/PostgreSQL 18, Better Auth, Zod 4, Node 24 LTS, monolithe modulaire (`domain` pur, `application`/ports, `infrastructure`), file de jobs durable en base, RLS par tenant, sauvegardes chiffrées prouvées en local. Il ne faut ni changer de framework, ni passer aux micro-services, ni ajouter Redis, Elasticsearch ou un bus de messages à cette échelle (pilote 1-2 logements, cible 20-150).

Ce qui coûte maintenant, par ordre de gravité vérifié :

**Le serveur unique porte tout.**
- `v2/compose.prod.yml` : un seul VPS (app + PostgreSQL + volumes photos), Caddy, Prometheus et Uptime Kuma en boucles locales. Si la machine tombe, tout tombe. Acceptable pour le pilote (ADR-06 § Conséquences), à revoir au-delà de 10 logements ou sous 99,5 % de disponibilité.
- Les planificateurs et la synchronisation fournisseur tournent dans le même processus que le web : une panne fournisseur ou une file qui sature affecte les pages voyageurs.
- Le provisionnement réel n'est pas fait : ADR-06 et ADR-07 non signés, domaine et SMTP réels (SPF/DKIM/DMARC) à créer, restauration sur copie de production non prouvée (`specs/005-mise-en-production/tasks.md` T003-T008, T040-T058 ouverts).

**Deux fonctions géantes concentrent le risque de maintenance.**
- `load` de `routes/hote/rapports/+page.server.ts` : complexité cyclomatique 287, 2 337 lignes (Archify COMP-7340f8590a93).
- `SynchroniserFournisseur.executer` (`application/use-cases/synchroniser-fournisseur.ts`) : complexité 112, 695 lignes (COMP-59322a0e779d).
- 213 fonctions signalées en complexité au total sur `v2/src`. Ce ne sont pas des défauts prouvés, mais des zones où corriger devient lent et risqué.

**Deux cycles de dépendances.**
- Cycle de modules `domain` ↔ `domain/apparence` (Archify COUP-c8d0ec111bc1, erreur) : `domain/identite-site.ts` et `domain/apparence/types.ts` se référencent mutuellement.
- Cycle d'imports différé entre `lib/server/fournisseur-outbox.ts` et `lib/server/outbox-jobs.ts` (COUP-6afc82cc4668, avertissement).

**Les traductions sont le plus gros module.**
- `lib/i18n` : 48 fichiers, environ 78 443 lignes, catalogues staff de plus de 3 500 lignes par langue (12 langues staff, 17 invité). Relecture pénible, risque de tout charger là où seule la langue servie est nécessaire.

**Performance : un seul point ouvert.**
- Lighthouse 100 presque partout ; `/reserver` mobile à 93-94, LCP simulé 3,08-3,12 s lié au CSS de rendu (66 Ko, 340 ms), report accepté dans `specs/004-ergonomie-experience-client/resultats.md` § 4.

**Conformité 2026 non branchée.**
- Facturation électronique : décision utilisateur du 2026-12-11 de ne pas utiliser de plateforme agréée externe et d'intégrer la facturation électronique au SaaS LCD. LCD génère déjà Factur-X et le FEC côté code ; 011 formalise le module interne (formats structurés, réception/import, statuts, piste d'audit) sans dépendance à un prestataire externe de transmission.
- Règlement européen location courte durée 2024/1028 (à confirmer dans sa version applicable en France) : numéro d'enregistrement par logement et partage d'activité aux autorités. À vérifier : champ par logement, blocage de publication sans numéro quand la commune l'exige, export mensuel. Non revérifié en ligne le 2026-12-11 (recherches web bloquées sauf facturation électronique).

**Objectif** : fiabiliser avant la bascule (hébergement signé, domaine/SMTP réels, restauration prouvée en production, facturation électronique interne au SaaS), séparer le travail de fond du web, découper les deux fonctions critiques, casser les deux cycles, verrouiller la non-régression par Archify en CI, sans changer de stack.

## 2. Relation avec les specs existantes

- **005 (mise en production)** : porte le provisionnement, la recette, la migration et la bascule. 011 ne la remplace pas ; US1 tire les décisions externes de 005 (T003-T008, T040-T058) et les ferme comme preuves, pas comme code.
- **006 (autonomie et finitions)** : exploitation autonome, outbox durable, disjoncteur, rétention, sauvegarde/restore locaux déjà livrés et prouvés. 011 ne rouvre pas 006 ; il sépare le worker du web et prouve les briques 006 sur la production réelle.
- **009 (comblement des divergences)** : paiement, caution, prix par canal, inbox WhatsApp livrés. 011 ajoute la couche conformité (facturation électronique intégrée au SaaS, enregistrement location courte durée) au-dessus de ces briques.
- **004 (ergonomie)** : mesures et écarts soldés ; 011 ne rouvre que le LCP `/reserver` (FR-020).
- **010 (i18n multilingue)** : catalogues et parité ; 011 ne change les traductions que pour le découpage par domaine et le chargement à la langue, pas pour le contenu.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Bascule sur un hébergement réel et prouvé (Priority: P1)

L'exploitant signe l'ADR d'hébergement, provisionne le VPS UE de l'ADR-06 (ou bascule le pilote Northflank de l'ADR-07 avec critères de sortie explicites), pose le domaine et le SMTP réels, et prouve sur la production réelle ce qui n'était prouvé qu'en local : e-mail reçu avec SPF/DKIM/DMARC valides, sauvegarde copiée hors serveur, restauration mesurée, alerte réelle reçue, retour arrière rejoué.

**Why this priority**: C'est le chemin critique. Tant que le serveur, le domaine et le SMTP sont fictifs ou non signés, toute optimisation du code reste une preuve locale.

**Independent Test**: sur le serveur provisionné, exécuter les contrôles 005 T050-T057 et archiver les preuves datées dans `docs/ops/preuves-mise-en-production-2026-11.md` (ou son équivalent daté).

**Acceptance Scenarios**:

1. **Given** les ADR-06/ADR-07, **When** l'exploitant contresigne (plafond mensuel, domaine, SMTP), **Then** la cible est unique et datée.
2. **Given** le VPS UE provisionné, **When** la pile démarre, **Then** `/api/ready` est vert (DB, schéma, RLS), HTTPS/HSTS valides, `/api/health` renvoie la version déployée.
3. **Given** le SMTP réel, **When** l'application envoie un e-mail externe, **Then** SPF/DKIM/DMARC passent et le message n'est pas en spam.
4. **Given** une sauvegarde de production, **When** elle est restaurée sur base jetable, **Then** durée RTO, âge RPO, comptes et totaux sont consignés et conformes (RPO 24 h, RTO 30 min).
5. **Given** un déploiement cassé, **When** le retour arrière se rejoue, **Then** la version précédente sert à nouveau et l'alerte arrive.

---

### User Story 2 - Le travail de fond tourne sans le web (Priority: P1)

Les planificateurs, la file de jobs durable et la synchronisation fournisseur/OTA tournent dans un conteneur `worker` séparé (même image, commande différente). Le web sert les pages ; le worker absorbe les pannes fournisseurs. Les photos partent sur un stockage S3 européen en production via le SDK officiel.

**Why this priority**: C'est le seul vrai changement d'architecture rentable à cette échelle. Il isole les pannes externes des parcours voyageurs et prépare la base managée sans rien réécrire.

**Independent Test**: arrêter le worker pendant une synchronisation (aucune perte, reprise au redémarrage), saturer un fournisseur simulé (les pages restent servies), écrire/lire/supprimer une photo en S3.

**Acceptance Scenarios**:

1. **Given** la pile démarrée, **When** `docker compose ps` s'affiche, **Then** les services `web` et `worker` tournent séparément et `worker` n'expose aucun port public.
2. **Given** le worker arrêté, **When** il redémarre, **Then** les jobs en attente (`jobs_outbox`, baux expirés) sont repris sans perte ni doublon.
3. **Given** un fournisseur en 429/5xx, **When** la synchro tourne côté worker, **Then** les pages web restent servies et le disjoncteur met l'intégration en pause avec alerte.
4. **Given** `STOCKAGE_BACKEND=s3`, **When** une photo est déposée, **Then** elle est écrite, lue et supprimée sur le seau S3 via `@aws-sdk/client-s3`, et le préflight refuse un S3 incomplet.

---

### User Story 3 - Les deux fonctions géantes sont découpées et les cycles cassés (Priority: P1)

Le chargement des rapports est découpé en agrégations SQL par bloc (séries, comparatifs, exports) ; la synchronisation fournisseur est découpée par fournisseur et par type d'événement ; le cycle `domain` ↔ `domain/apparence` et le cycle d'imports outbox sont cassés par un noyau de types partagés. La couverture et les tests existants restent verts à chaque découpage.

**Why this priority**: Ce sont les deux seuls endroits où une correction future peut casser loin. Le diagnostic les désigne nommément ; les traiter avant la bascule évite de les porter en production.

**Independent Test**: Archify revérifie le périmètre (0 cycle, complexités des deux fonctions divisées au moins par deux), suite Vitest et typecheck verts, reçus de non-régression sur les rapports et la synchro.

**Acceptance Scenarios**:

1. **Given** `routes/hote/rapports/+page.server.ts`, **When** le découpage est fait, **Then** aucun `load` ne dépasse la complexité 25 et chaque bloc est une agrégation testée.
2. **Given** `SynchroniserFournisseur`, **When** le découpage est fait, **Then** chaque fournisseur a son orchestrateur et chaque type d'événement son handler, avec rejeu idempotent prouvé.
3. **Given** le graphe de modules, **When** Archify rejoue, **Then** `coupling/cycle` et `coupling/import-cycle` sont à 0 sur `v2/src`.

---

### User Story 4 - Conformité 2026 : facturation électronique et enregistrement location courte durée (Priority: P1)

Les factures B2B sont émises au format structuré retenu (Factur-X et formats associés) par le module de facturation intégré au SaaS LCD, sans plateforme agréée externe, avec statuts de cycle suivis ; la réception électronique est assurée dans le même SaaS. Chaque logement porte son numéro d'enregistrement quand la commune l'exige, la publication est bloquée sans numéro dans les communes concernées, et un export mensuel d'activité est produisible pour l'autorité.

**Why this priority**: Par décision utilisateur du 2026-12-11, la facturation électronique est portée par le SaaS lui-même plutôt que par un prestataire externe : les formats structurés, les statuts et la piste d'audit deviennent un engagement intégré au produit. Le règlement européen 2024/1028 rend l'enregistrement et le partage d'activité obligatoires là où les États les activent.

**Independent Test**: émettre une facture test depuis le module intégré (statuts suivis), réceptionner/importer une facture électronique test, publier un logement sans numéro dans une commune à enregistrement (blocage), produire l'export mensuel d'un logement test.

**Acceptance Scenarios**:

1. **Given** une facture B2B, **When** elle est émise, **Then** elle est produite par le module intégré au format retenu et son statut de cycle est visible dans l'écran factures.
2. **Given** une facture entrante, **When** elle est importée/réceptionnée dans le SaaS, **Then** elle est enregistrée avec sa piste d'audit et rapprochable.
3. **Given** une commune à enregistrement obligatoire, **When** un logement sans numéro demande la publication, **Then** la publication est refusée avec le motif, dans la langue servie.
4. **Given** un mois d'activité, **When** l'export autorité est demandé, **Then** il contient nuitées et revenus par logement au format attendu par l'autorité compétente (à confirmer par commune).

---

### User Story 5 - Performance `/reserver` et garde-fou qualité en CI (Priority: P2)

Le LCP mobile de `/reserver` repasse sous 2,5 s (CSS de rendu allégé, images déjà responsives). Un job CI rejoue le diagnostic Archify sur `v2/src` avec une baseline versionnée : aucun nouveau cycle, aucune nouvelle fonction au-dessus des seuils sans décision tracée.

**Why this priority**: `/reserver` est la page qui encaisse ; son LCP est le seul score sous 100 mesuré. La baseline CI transforme un diagnostic ponctuel en garde-fou durable, sans bloquer l'existant.

**Independent Test**: Lighthouse mobile sur build de production (`/reserver` ≥ 95, LCP ≤ 2,5 s), CI rouge sur un cycle volontairement réintroduit en branche de test puis vert après retrait.

**Acceptance Scenarios**:

1. **Given** le build de production, **When** Lighthouse mobile mesure `/reserver`, **Then** performance ≥ 95 et LCP ≤ 2,5 s, budgets JS inchangés.
2. **Given** une PR qui réintroduit un cycle de modules, **When** le job qualité tourne, **Then** il échoue en nommant le cycle ; **Given** la baseline adoptée, **When** rien ne change, **Then** le job reste vert.

---

### User Story 6 - Options différées, tracées et non construites (Priority: P3)

Base PostgreSQL managée européenne avec restauration à la minute (PITR), compilation des traductions type Paraglide JS (inlang), application mobile native (Capacitor), Node 26 quand LTS, observabilité complète (Sentry/OpenTelemetry étendu) : chacune est cadrée avec son déclencheur mesurable et sa décision tracée, aucune n'est construite maintenant.

**Why this priority**: Ce sont les « mieux que nous » fin 2026 plausibles ; les écrire avec leurs seuils évite les réécritures impulsives et les manques silencieux.

**Independent Test**: relire l'inventaire, vérifier que chaque option a un seuil chiffré et un porteur, décider construire/différer/écarter.

**Acceptance Scenarios**:

1. **Given** l'inventaire, **When** un seuil est franchi (> 10 logements actifs, poids i18n mesuré, besoin stores prouvé), **Then** l'option devient une histoire d'une spec dédiée.
2. **Given** une option écartée, **When** la décision est tracée, **Then** elle ne revient qu'avec une preuve nouvelle.

### Edge Cases

- Worker et web démarrés ensemble sur la même base : le verrou à bail (`FOR UPDATE SKIP LOCKED`) reste la garantie d'exécution unique ; deux workers ne traitent jamais le même job.
- Émission électronique interrompue : la facture reste en brouillon avec statut « émission en échec », rejeu possible, jamais marquée émise à tort.
- Numéro d'enregistrement invalide ou commune mal orthographiée : le blocage de publication donne le motif exact, jamais un refus muet.
- Baseline Archify adoptée alors qu'un cycle préexiste : le cycle accepté reste visible (rouge) jusqu'à son retrait (US3), il ne devient pas invisible.
- CSS `/reserver` allégé : aucune régression 320 px, cibles 44 px, ni axe (les gates 004 restent verts).
- Géographies hors France : le module interne applique les formats et mentions du pays du tenant ; un tenant étranger n'est ni bloqué ni forcé au format français.

## Requirements *(mandatory)*

### Functional Requirements

**Bascule et exploitation réelle**

- **FR-001**: L'ADR d'hébergement MUST être contresigné (cible ADR-06 VPS UE ou pilote ADR-07 avec critères de sortie datés, plafond mensuel, domaine, SMTP) avant tout engagement de coût.
- **FR-002**: L'environnement public MUST être prouvé sur le serveur réel : `/api/ready` vert, HTTPS/HSTS, e-mail réel SPF/DKIM/DMARC, moniteur externe alertant en moins de 5 minutes.
- **FR-003**: La sauvegarde de production MUST être restaurée sur base jetable avec preuve datée (RPO < 24 h, RTO < 30 min, comptes/totaux) ; la procédure de retour arrière MUST être rejouée et mesurée.

**Séparation worker et stockage**

- **FR-004**: Un service `worker` MUST exécuter planificateurs, file durable et synchronisation fournisseur hors du processus web, sans port public, avec reprise des baux expirés au démarrage.
- **FR-005**: Le déclencheur unique par tâche MUST être conservé (un cran HTTP ou le worker, jamais deux) ; le journal d'exécution et le contrôle d'absence (2× cadence) restent actifs côté worker.
- **FR-006**: En production, le stockage photos MUST être S3-compatible européen via `@aws-sdk/client-s3` ; le préflight MUST refuser un backend incomplet et `/secrets` afficher le backend actif. La signature maison existante (`signature-s3.ts`) est remplacée ou conservée seulement si les vecteurs de test officiels passent inchangés.
- **FR-007**: La pile MUST rester mono-instance au go-live ; tout passage multi-instance exige une spec dédiée (files et rate-limit partagés).

**Découpage et cycles**

- **FR-008**: Le `load` des rapports MUST être découpé en agrégations SQL bornées par bloc ; aucune fonction du fichier ne MUST dépasser une complexité cyclomatique de 25 après découpage.
- **FR-009**: La synchronisation fournisseur MUST être découpée par fournisseur et par type d'événement, avec handlers idempotents et rejeu prouvé par test.
- **FR-010**: Le cycle `domain` ↔ `domain/apparence` MUST être cassé (types partagés dans un noyau sans dépendance retour) ; Archify MUST rapporter 0 `coupling/cycle` sur `v2/src`.
- **FR-011**: Le cycle d'imports `fournisseur-outbox` ↔ `outbox-jobs` MUST être cassé ; Archify MUST rapporter 0 `coupling/import-cycle` sur `v2/src`.
- **FR-012**: Les catalogues i18n MUST être découpés par grand domaine (fichiers < 1 500 lignes) ; le chargement navigateur MUST ne servir que la langue demandée sur les surfaces publiques. La compilation type Paraglide reste une option US6, pas un préalable.

**Conformité 2026**

- **FR-013**: Un module de facturation électronique intégré au SaaS LCD MUST produire les factures aux formats structurés retenus (Factur-X en premier, UBL/CII si retenus), réceptionner/importer les factures entrantes, suivre les statuts de cycle et conserver une piste d'audit, sans plateforme agréée externe ni dépendance obligatoire à un prestataire de transmission.
- **FR-014**: Le tenant MUST pouvoir choisir les formats actifs pour son pays ; le FEC et l'export comptable existants restent inchangés.
- **FR-015**: Le numéro d'enregistrement de location courte durée MUST être un champ par logement ; la publication MUST être bloquée sans numéro valide dans les communes à enregistrement obligatoire, avec motif traduit. Le texte applicable (règlement 2024/1028 et droit national/communal) MUST être revérifié et daté avant implémentation.
- **FR-016**: Un export mensuel d'activité par logement (nuitées, revenus, référence d'enregistrement) MUST être produisible pour l'autorité compétente, au format confirmé.

**Performance et qualité**

- **FR-017**: Le CSS de rendu de `/reserver` MUST être réduit (critique minimal en ligne, reste différé) ; Lighthouse mobile du build de production MUST atteindre performance ≥ 95 et LCP ≤ 2,5 s sans régression des gates 004 (320 px, 44 px, axe).
- **FR-018**: Un job CI MUST rejouer Archify `code-analysis check` sur `v2/src` avec baseline versionnée (`--fail-on warning --new-only` ou équivalent) ; tout nouveau cycle ou dépassement de seuil MUST échouer la CI en nommant le constat.
- **FR-019**: La stack courante MUST être conservée (SvelteKit 3/Svelte 5, Vite 8, Tailwind 4, Drizzle, PostgreSQL 18, Better Auth, Zod 4, Node 24 LTS) ; toute substitution exige une ADR avec preuve chiffrée. Aucun ajout Redis/Elasticsearch/bus de messages sans cette ADR.

**Options différées (sous décision)**

- **FR-020**: Base managée UE avec PITR : à construire au-delà de 10 logements actifs ou si RPO/RTO prouvés ne tiennent plus. `compose.prod.external-db.yml` est le point de départ.
- **FR-021**: Compilation i18n type Paraglide JS : à construire seulement si le poids mesuré des catalogues dégrade le budget JS ou le LCP.
- **FR-022**: Application mobile native (Capacitor) : à construire seulement si un besoin stores/push natif est prouvé ; la PWA actuelle suffit au terrain.
- **FR-023**: Node 26 LTS et observabilité étendue (Sentry/OpenTelemetry) : à adopter à leur stabilisation LTS et au volume qui les justifie.

### Key Entities

- **Bascule prouvée** : serveur, domaine, SMTP, preuves datées (ready, e-mail, restauration, alerte, rollback) rattachées à l'ADR signé.
- **Worker** : processus de fond, file durable partagée avec le web, baux, backoff, journal d'exécution, aucun port public.
- **Fournisseur synchronisé** : orchestrateur par fournisseur, handlers par événement, demandes rejouables, disjoncteur.
- **Bloc de rapport** : agrégation SQL bornée, paramètres validés, résultat sérialisable testé.
- **Noyau de types partagés** : types d'apparence/identité sans dépendance au reste du domaine.
- **Catalogue i18n par domaine** : fichier < 1 500 lignes, un domaine, chargement à la langue.
- **Facture électronique interne** : format (Factur-X/UBL/CII), module émetteur intégré au SaaS, statut de cycle, tentatives, rejeu, piste d'audit.
- **Enregistrement location courte durée** : logement, numéro, commune, statut de validité, blocage de publication.
- **Export d'activité mensuel** : logement, période, nuitées, revenus, numéro d'enregistrement.
- **Baseline qualité** : constats Archify acceptés avec motif, fingerprint code, date de réexamen.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: ADR signé, `/api/ready` vert en public, e-mail SPF/DKIM/DMARC valide, alerte externe < 5 min — preuves datées (005 T050-T058).
- **SC-002**: Restauration de production prouvée : RPO < 24 h, RTO < 30 min, comptes et totaux conformes au manifeste.
- **SC-003**: Worker séparé en production : arrêt/redémarrage sans perte de job ; panne fournisseur simulée sans impact sur les pages ; photos S3 écrites/lues/supprimées via le SDK officiel.
- **SC-004**: Archify sur `v2/src` : 0 cycle de modules, 0 cycle d'imports ; complexités rapports ≤ 25 et synchro fournisseur ≤ 25 par fonction.
- **SC-005**: Catalogues i18n : aucun fichier > 1 500 lignes ; surface publique servie dans la seule langue demandée (vérifié par test/budget).
- **SC-006**: Facturation électronique intégrée : facture test émise par le module du SaaS, statuts suivis, facture entrante réceptionnée/importée avec piste d'audit ; tenant étranger non bloqué.
- **SC-007**: Enregistrement STR : logement sans numéro bloqué en publication dans une commune à enregistrement ; export mensuel d'activité produit sur un logement test.
- **SC-008**: `/reserver` mobile : Lighthouse performance ≥ 95, LCP ≤ 2,5 s sur build de production ; gates 004 toujours verts.
- **SC-009**: CI qualité Archify verte sur baseline ; rouge prouvé sur réintroduction volontaire d'un cycle (branche de test).

## Assumptions

- Stack et versions actuelles (`v2/package.json` lu le 2026-12-11) restent la référence ; Dependabot continue ses propositions prouvées par la CI (006 FR-011).
- ADR-06 (VPS UE 5-15 €/mois) est la cible commerciale ; ADR-07 (Northflank, crédit 20 $) ne vaut que pour le pilote pré-encaissement, avec sortie obligatoire au premier encaissement réel ou au-delà de 2 logements.
- La base reste PostgreSQL auto-hébergé tant que les seuils FR-020 ne sont pas franchis ; RLS et rôle `lcd_app` sont les garde-fous, pas la plateforme.
- Décision actée le 2026-12-11 : facturation électronique intégrée au SaaS LCD, sans plateforme agréée externe (T-21). Le format dû par l'autorité STR reste une décision externe datée (T-22), pas un choix de librairie.
- Les preuves locales de 006 (sauvegarde, restauration, outbox, disjoncteur) sont acquises ; 011 les rejoue en production réelle.

## Décisions à trancher

| Réf | Question | Proposition par défaut | Réf. spec 011 |
|---|---|---|---|
| T-21 | Facturation électronique : plateforme agréée externe ou module intégré au SaaS | **Décidé le 2026-12-11 : module intégré au SaaS LCD, sans plateforme agréée externe** ; formats retenus à confirmer (Factur-X d'abord, UBL/CII si besoin) | US4, FR-013 |
| T-22 | Enregistrement STR : communes concernées au lancement, format d'export autorité, texte applicable vérifié | Champ + blocage publication + export CSV daté, relecture du règlement 2024/1028 avant code | US4, FR-015/016 |
| T-23 | Hébergement : ADR-06 VPS signé ou ADR-07 Northflank pilote | ADR-06 dès le premier encaissement ; ADR-07 seulement pré-encaissement | US1, FR-001 |
| T-24 | Seuil base managée PITR et seuil compilation i18n | > 10 logements actifs ; poids i18n mesuré dégradant budget/LCP | US6, FR-020/021 |

## Out of Scope

- La mise en production elle-même (005) : 011 la durcit et la prouve, ne la remplace pas.
- Le remplacement de la stack (framework, base, auth) et l'ajout de Redis/Elasticsearch/bus de messages sans ADR chiffrée (FR-019).
- Le multi-instance et la haute disponibilité avant les seuils FR-020.
- Les places de marché et canaux de distribution (analyse alternatives 2026-12) : hors périmètre architecture.
- Le contenu des traductions et la parité métier (002, 009, 010) : 011 ne touche que structure et chargement.
