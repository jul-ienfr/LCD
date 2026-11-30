/**
 * Rétentions bornées (spec 006, FR-015 et FR-053).
 *
 * Les traces techniques ont des durées fixes appliquées par la migration
 * `0108_retention_bornee`. Les nouvelles données métier RGPD ont une durée
 * par défaut, que chaque tenant peut ajuster dans son registre (1 à 120 mois).
 */

/** Événements canal (webhooks entrants) : 180 jours, échecs conservés. */
export const RETENTION_EVENEMENTS_CANAL_JOURS = 180;

/** Livraisons webhook (sortantes) : 90 jours, jamais une livraison due. */
export const RETENTION_LIVRAISONS_WEBHOOK_JOURS = 90;

/** Exécutions d'automatisation : 180 jours (le message reste la trace). */
export const RETENTION_EXECUTIONS_AUTOMATISATION_JOURS = 180;

/** Tentatives de connexion (anti-abus) : 30 jours, blocages actifs conservés. */
export const RETENTION_TENTATIVES_CONNEXION_JOURS = 30;

/** Journaux applicatifs (FR-016) : 30 jours — de quoi diagnostiquer un
 *  incident passé sans archiver des traces d'exploitation (plancher SQL : 7). */
export const RETENTION_JOURNAUX_APPLICATIFS_JOURS = 30;

/** Jobs de la file durable (FR-025/FR-026) : 30 jours d'historique terminal. */
export const RETENTION_JOBS_OUTBOX_JOURS = 30;

/** Dépenses et justificatifs (FR-053) : 10 ans, durée comptable par défaut. */
export const RETENTION_DEPENSES_MOIS = 120;

/** Pointages terrain (FR-053) : 5 ans par défaut, réglable par tenant. */
export const RETENTION_POINTAGES_MOIS = 60;

/** Preuves et historique de validation (FR-053) : 3 ans par défaut. */
export const RETENTION_VALIDATIONS_MOIS = 36;
