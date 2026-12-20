/**
 * T504 — Port des requêtes d'agrégats pour le reporting.
 *
 * Fournit les données brutes (réservations d'une période, mandats actifs par
 * logement) nécessaires aux calculs d'agrégats du domaine
 * (`calculerLigneReleve`, `calculerMixCanal`, `calculerIndicateurs`).
 *
 * Les calculs restent dans le domaine pur ; ce port ne fait que projeter les
 * données de la base. L'implémentation Drizzle vit dans
 * `infrastructure/db/repositories/rapports-repository.ts`.
 */

/** Réservation projetée pour les agrégats de reporting. */
export interface ReservationPeriodeRapport {
  /** Identifiant de la réservation (absent des fakes historiques). */
  id?: string;
  logementId: string;
  /** Début du séjour AAAA-MM-JJ. */
  debut: string;
  /** Fin du séjour AAAA-MM-JJ (exclusive). */
  fin: string;
  /** Statut de la réservation (`confirmee`, `annulee`, …). */
  statut: string;
  montantCentimes: number;
  /** Nombre de voyageurs, pour la taille des groupes. */
  voyageurs?: number;
  /** Commission OTA connue pour cette réservation. */
  commissionCanalCentimes?: number;
  /** Frais de canal connus. */
  fraisCanalCentimes?: number;
  /** Date de création, pour le délai de réservation (lead time). */
  createdAt?: Date | null;
  /** Date de confirmation du départ, pour les départs en attente. */
  departConfirmeLe?: Date | null;
  /** Email du voyageur, pour les clients récurrents (jamais exposé). */
  clientEmail?: string | null;
  /**
   * Source de la réservation (`direct`, `widget`, `promo:X`, `utm:…`,
   * `demande:X` ou `fournisseur:<code>`). Sert au mix canal.
   */
  source: string;
}

/** Logement avec son mandat propriétaire actif, pour le relevé. */
export interface LogementAvecMandat {
  logementId: string;
  logementNom: string;
  proprietaireId: string;
  proprietaireNom: string;
  /** Email du propriétaire (null si absent) : destinataire des relevés. */
  proprietaireEmail: string | null;
  /** Langue de l'e-mail propriétaire (préférence persistée, défaut fr). */
  proprietaireLangue?: string;
  commissionBp: number;
  chargesMensuellesCentimes: number;
}

export interface RapportsRepository {
  /**
   * Réservations chevauchant la période `[premierJour, dernierJourExclu)`.
   * Une réservation chevauche si `debut < dernierJourExclu` et
   * `fin > premierJour`. Annulées incluses (le domaine les filtre).
   */
  listerReservationsPeriode(
    tenantId: string,
    premierJour: string,
    dernierJourExclu: string,
    zoneId?: string,
  ): Promise<ReservationPeriodeRapport[]>;

  /**
   * Tous les logements du tenant rattachés à un propriétaire par un mandat
   * actif, avec le nom du propriétaire et les termes financiers du mandat.
   */
  listerLogementsAvecMandat(
    tenantId: string,
    zoneId?: string,
  ): Promise<LogementAvecMandat[]>;

  /**
   * FR-048 — dépenses dont la date tombe dans `[premierJour, dernierJour]`,
   * projetées pour l'imputation aux charges du relevé. Méthode facultative :
   * une implémentation qui ne la fournit pas produit un relevé sans dépenses.
   */
  listerDepensesPeriode?(
    tenantId: string,
    premierJour: string,
    dernierJour: string,
  ): Promise<DepensePeriodeRapport[]>;

  /**
   * FR-058 — commandes d'upsells confirmées ou livrées rattachées aux
   * réservations fournies. Sert au rendement moyen par séjour des
   * prévisions de revenus. Méthode facultative : sans elle, la projection
   * d'upsells reste nulle.
   */
  listerUpsellsParReservation?(
    tenantId: string,
    reservationIds: readonly string[],
  ): Promise<UpsellPeriodeRapport[]>;
}

/** Commande d'upsell projetée pour les prévisions. */
export interface UpsellPeriodeRapport {
  reservationId: string;
  montantCentimes: number;
}

/** Dépense projetée pour l'imputation au relevé propriétaire. */
export interface DepensePeriodeRapport {
  logementId: string | null;
  proprietaireId: string | null;
  /** `bien`, `proprietaire` ou `espace`. */
  imputation: string;
  montantCentimes: number;
  /** Date de la dépense AAAA-MM-JJ. */
  dateDepense: string;
}
