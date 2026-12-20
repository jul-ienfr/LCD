# Notes de décision 011 — 2026-12-15

Notes datées qui soldent T003 et T060–T063 (spec 011). Aucun code n'est
produit par ces notes : elles fixent les formats retenus et les seuils de
déclenchement des options différées.

## T003 / FR-013 — Facturation électronique : formats retenus

- **Décision actée le 2026-12-11 (T-21)** : module **intégré au SaaS LCD**,
  sans plateforme agréée externe ni dépendance obligatoire à un prestataire de
  transmission.
- **Formats** : **Factur-X en premier** (format français de la facture
  électronique), avec **UBL et CII** disponibles en option si un pays ou un
  tenant les exige. La sélection des formats actifs reste par pays/tenant
  (FR-014) ; le FEC et l'export comptable existants restent inchangés.
- **Mentions par pays** : paramétrées par tenant, France par défaut ; chaque
  format est produit depuis le même modèle de facture du domaine.
- **Périmètre du module** : production, réception/import des factures
  entrantes, statuts de cycle sur la facture, piste d'audit, rejeu en cas
  d'échec d'émission. Aucun appel sortant obligatoire vers une plateforme
  agréée.

## T060 / FR-020 — Base managée UE avec PITR

- **Seuil** : au-delà de **10 logements actifs**, ou si les RPO/RTO prouvés ne
  tiennent plus.
- **État au 2026-12-15** : la bascule réelle (US1) n'est pas faite ; le socle
  est PostgreSQL 18 auto-hébergé avec sauvegardes chiffrées et restauration
  prouvée localement (005/006). Le seuil n'est pas atteint.
- **Décision** : rester sur PostgreSQL auto-hébergé pour le pilote ; ne rien
  construire avant le seuil. Point de départ déjà présent :
  `v2/compose.prod.external-db.yml`. Réévaluation au franchissement du seuil.

## T061 / FR-021 — Compilation i18n type Paraglide JS

- **Seuil** : poids mesuré des catalogues dégradant le budget JS ou le LCP.
- **Mesure 2026-12-15** : aucun catalogue n'est importé par un composant
  `.svelte` ; les `load` server-side résolvent la langue et ne passent au
  navigateur que la section demandée ; le test de budget JS est vert ; après
  T034 le plus gros fichier de catalogue fait 1 036 lignes (aucun fichier
  > 1 500 lignes sur 128).
- **Décision** : conserver les catalogues TS actuels ; pas de migration
  Paraglide tant que la mesure ne montre pas de dégradation du budget JS ou du
  LCP.

## T062 / FR-022 — Application mobile native Capacitor

- **Seuil** : besoin stores/push natif prouvé.
- **Référence** : ADR-09 (PWA d'abord, Capacitor ensuite). Aucun besoin
  stores/push natif n'est prouvé à ce jour ; la PWA actuelle couvre le terrain
  (installation, hors-ligne, notifications web configurées).
- **Décision** : pas de Capacitor ; réexaminer au premier besoin prouvé.

## T063 / FR-023 — Node 26 LTS et observabilité étendue

- **Seuil** : Node 26 en LTS stable et volume justifiant Sentry/OpenTelemetry.
- **État 2026-12-15** : `engines` `>=24 <27` ; Node 24 LTS est la version
  courante ; `@opentelemetry/api` et le câblage `SENTRY_DSN` existent déjà ;
  le volume n'impose pas encore OpenTelemetry complet.
- **Décision** : rester sur Node 24 LTS ; réévaluer Node 26 quand sa version
  LTS est publiée et l'observabilité étendue quand le volume la justifie.
