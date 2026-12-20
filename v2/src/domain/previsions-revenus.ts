/**
 * FR-058 — Prévisions de revenus.
 *
 * Domaine pur : à partir des réservations déjà connues, des capacités des
 * logements et de l'historique d'upsells, projette le chiffre d'affaires
 * mois par mois sur un horizon borné.
 *
 * Principes :
 * - seules les réservations confirmées comptent (`brouillon` et `annulee`
 *   sont exclues) ;
 * - le CA d'un séjour est réparti au prorata des nuits réellement passées
 *   dans chaque mois, jamais imputé en bloc au mois d'arrivée ;
 * - les nuits déjà écoulées du mois courant ne sont pas proposées à la
 *   vente : le « reste à vendre » ne compte que les nuits futures ;
 * - le potentiel est calculé au tarif moyen constaté (ADR) du mois, sans
 *   inventer de taux de remplissage cible ;
 * - les upsells sont projetés au rendement moyen par séjour observé sur
 *   l'historique fourni, et signalés comme une hypothèse.
 */

import {
  ajouterJours,
  decalerMois,
  joursDuMois,
  moisValide,
  nuitsEntre,
} from "./calendrier";
import { nuitsBloqueesUniques } from "./statistiques";
import type { Centimes } from "./pricing";

export const HORIZON_MIN_MOIS = 1;
export const HORIZON_MAX_MOIS = 24;
export const HORIZON_DEFAUT_MOIS = 6;

/** Statuts qui représentent une réservation réellement engagée. */
export function statutCompteEnPrevision(statut: string): boolean {
  return statut !== "annulee" && statut !== "brouillon";
}

export interface ReservationPrevision {
  logementId: string;
  /** AAAA-MM-JJ, inclus. */
  debut: string;
  /** AAAA-MM-JJ, exclusif. */
  fin: string;
  statut: string;
  montantCentimes: Centimes;
}

export interface HistoriqueUpsells {
  /** Nombre de séjours de la fenêtre d'historique. */
  sejours: number;
  /** CA d'upsells rattaché à ces séjours. */
  caUpsellsCentimes: Centimes;
  /** Nombre de séjours ayant au moins un upsell. */
  sejoursAvecUpsell: number;
}

/** Nuit rendue indisponible (travaux, propriétaire, import OTA…). */
export interface BlocagePrevision {
  logementId: string;
  debut: string;
  fin: string;
}

export interface PrevisionMois {
  /** AAAA-MM. */
  mois: string;
  /** Nuits vendables sur le mois (logements × jours). */
  nuitsDisponibles: number;
  /** Nuits déjà réservées sur le mois. */
  nuitsReservees: number;
  /** Nuits futures encore libres. */
  nuitsRestantes: number;
  /** CA d'hébergement réservé, au prorata des nuits du mois. */
  caReserveCentimes: Centimes;
  /** CA d'upsells projeté. */
  caUpsellsCentimes: Centimes;
  /** CA total projeté (hébergement + upsells). */
  caTotalCentimes: Centimes;
  /** Taux d'occupation du mois (peut dépasser 1 si données incohérentes). */
  tauxOccupation: number;
  /** Tarif moyen par nuit réservée. */
  adrCentimes: Centimes;
  /** Revenu par nuit disponible. */
  revparCentimes: Centimes;
  /** CA potentiel des nuits restantes au tarif moyen du mois. */
  caPotentielCentimes: Centimes;
}

export interface PrevisionsRevenus {
  mois: readonly PrevisionMois[];
  nuitsDisponibles: number;
  nuitsReservees: number;
  nuitsRestantes: number;
  caReserveCentimes: Centimes;
  caUpsellsCentimes: Centimes;
  caTotalCentimes: Centimes;
  caPotentielCentimes: Centimes;
  tauxOccupation: number;
  adrCentimes: Centimes;
  revparCentimes: Centimes;
  upsells: {
    sejoursHistoriques: number;
    caHistoriqueCentimes: Centimes;
    parSejourCentimes: Centimes;
    sejoursAvecUpsell: number;
    tauxAttache: number;
  };
  /** Hypothèses explicites, affichées telles quelles à l'utilisateur. */
  hypotheses: readonly string[];
}

export interface EntreePrevisions {
  /** Premier mois de l'horizon (AAAA-MM). */
  moisDebut: string;
  /** Nombre de mois de l'horizon, borné à 1–24. */
  horizonMois: number;
  /** Nombre de logements actifs pris en compte. */
  nombreLogements: number;
  /** Réservations connues, tous statuts. */
  reservations: readonly ReservationPrevision[];
  /** Blocages connus, déjà bornés au périmètre. */
  blocages?: readonly BlocagePrevision[];
  /** Historique d'upsells de la fenêtre de référence (facultatif). */
  historiqueUpsells?: HistoriqueUpsells;
  /** Jour courant ISO ; défaut : aucune découpe passé/futur. */
  aujourdHui?: string;
}

function texteDateValide(date: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && Number.isFinite(Date.parse(date));
}

/** Nuits de `[debut, fin)` comprises dans `[borneDebut, borneFin)`. */
function nuitsDansIntervalle(
  debut: string,
  fin: string,
  borneDebut: string,
  borneFin: string,
): number {
  const d = debut > borneDebut ? debut : borneDebut;
  const f = fin < borneFin ? fin : borneFin;
  return nuitsEntre(d, f);
}

function arrondi(valeur: number): number {
  return Math.round(valeur);
}

/**
 * Projette le CA sur l'horizon demandé.
 *
 * Lève une erreur explicite si le mois de départ ou l'horizon est invalide :
 * un écran de prévision ne doit jamais afficher un résultat silencieusement
 * faux à cause d'un paramètre d'URL.
 */
export function calculerPrevisionsRevenus(
  entree: EntreePrevisions,
): PrevisionsRevenus {
  if (!moisValide(entree.moisDebut)) {
    throw new Error(`Mois de départ invalide : ${entree.moisDebut}`);
  }
  if (
    !Number.isInteger(entree.horizonMois) ||
    entree.horizonMois < HORIZON_MIN_MOIS ||
    entree.horizonMois > HORIZON_MAX_MOIS
  ) {
    throw new Error(
      `Horizon invalide : ${entree.horizonMois} (attendu ${HORIZON_MIN_MOIS}–${HORIZON_MAX_MOIS}).`,
    );
  }
  if (!Number.isInteger(entree.nombreLogements) || entree.nombreLogements < 0) {
    throw new Error("Le nombre de logements doit être un entier positif ou nul.");
  }
  if (entree.aujourdHui && !texteDateValide(entree.aujourdHui)) {
    throw new Error(`Date du jour invalide : ${entree.aujourdHui}`);
  }

  const aujourdHui = entree.aujourdHui ?? "";
  const reservations = entree.reservations.filter(
    (reservation) =>
      statutCompteEnPrevision(reservation.statut) &&
      texteDateValide(reservation.debut) &&
      texteDateValide(reservation.fin) &&
      reservation.fin > reservation.debut &&
      Number.isInteger(reservation.montantCentimes),
  );

  const historique = entree.historiqueUpsells ?? {
    sejours: 0,
    caUpsellsCentimes: 0,
    sejoursAvecUpsell: 0,
  };
  const sejoursHistoriques = Math.max(0, historique.sejours);
  const caHistoriqueCentimes = Math.max(0, historique.caUpsellsCentimes);
  const sejoursAvecUpsell = Math.min(
    sejoursHistoriques,
    Math.max(0, historique.sejoursAvecUpsell),
  );
  const upsellParSejourCentimes =
    sejoursHistoriques > 0
      ? arrondi(caHistoriqueCentimes / sejoursHistoriques)
      : 0;
  const tauxAttache =
    sejoursHistoriques > 0 ? sejoursAvecUpsell / sejoursHistoriques : 0;

  const mois: PrevisionMois[] = [];
  let curseur = entree.moisDebut;

  for (let index = 0; index < entree.horizonMois; index += 1) {
    const jours = joursDuMois(curseur);
    const premierJour = jours[0]!;
    const dernierJour = jours[jours.length - 1]!;
    const finMoisExclue = ajouterJours(dernierJour, 1);

    const blocagesMois = nuitsBloqueesUniques(
      entree.blocages ?? [],
      premierJour,
      finMoisExclue,
    );
    const nuitsDisponibles = Math.max(
      0,
      entree.nombreLogements * jours.length - blocagesMois,
    );

    // Nuits déjà écoulées : non vendables. On ne compte que le futur.
    const debutUtile =
      aujourdHui && aujourdHui > premierJour ? aujourdHui : premierJour;
    const blocagesUtiles =
      debutUtile < finMoisExclue
        ? nuitsBloqueesUniques(
            entree.blocages ?? [],
            debutUtile,
            finMoisExclue,
          )
        : 0;
    const nuitsUtiles =
      debutUtile < finMoisExclue
        ? Math.max(
            0,
            entree.nombreLogements * nuitsEntre(debutUtile, finMoisExclue) -
              blocagesUtiles,
          )
        : 0;

    let nuitsReservees = 0;
    let nuitsRestantes = 0;
    let caReserveCentimes = 0;
    let sejoursPrevus = 0;

    for (const reservation of reservations) {
      if (reservation.debut >= finMoisExclue || reservation.fin <= premierJour) {
        continue;
      }
      const nuitsTotales = nuitsEntre(reservation.debut, reservation.fin);
      // Le filtre des réservations garantit une intersection non vide.
      const nuitsMois = nuitsDansIntervalle(
        reservation.debut,
        reservation.fin,
        premierJour,
        finMoisExclue,
      );

      nuitsReservees += nuitsMois;
      caReserveCentimes += arrondi(
        (reservation.montantCentimes * nuitsMois) / nuitsTotales,
      );

      // Seuls les séjours qui démarrent dans la partie encore utile du mois
      // peuvent générer des upsells projetés.
      if (reservation.debut >= debutUtile && reservation.debut < finMoisExclue) {
        sejoursPrevus += 1;
      }
    }

    let nuitsReserveesFutures = 0;
    if (nuitsUtiles > 0) {
      for (const reservation of reservations) {
        if (reservation.debut >= finMoisExclue || reservation.fin <= debutUtile) {
          continue;
        }
        nuitsReserveesFutures += nuitsDansIntervalle(
          reservation.debut,
          reservation.fin,
          debutUtile,
          finMoisExclue,
        );
      }
    }
    nuitsRestantes = Math.max(0, nuitsUtiles - nuitsReserveesFutures);

    const tauxOccupation =
      nuitsDisponibles > 0 ? nuitsReservees / nuitsDisponibles : 0;
    const adrCentimes =
      nuitsReservees > 0 ? arrondi(caReserveCentimes / nuitsReservees) : 0;

    const caUpsellsCentimes = sejoursPrevus * upsellParSejourCentimes;
    const caTotalCentimes = caReserveCentimes + caUpsellsCentimes;

    mois.push({
      mois: curseur,
      nuitsDisponibles,
      nuitsReservees,
      nuitsRestantes,
      caReserveCentimes,
      caUpsellsCentimes,
      caTotalCentimes,
      tauxOccupation,
      adrCentimes,
      revparCentimes:
        nuitsDisponibles > 0 ? arrondi(caTotalCentimes / nuitsDisponibles) : 0,
      caPotentielCentimes: nuitsRestantes * adrCentimes,
    });

    curseur = decalerMois(curseur, 1);
  }

  const somme = (selection: (m: PrevisionMois) => number): number =>
    mois.reduce((total, m) => total + selection(m), 0);

  const nuitsDisponibles = somme((m) => m.nuitsDisponibles);
  const nuitsReservees = somme((m) => m.nuitsReservees);
  const nuitsRestantes = somme((m) => m.nuitsRestantes);
  const caReserveCentimes = somme((m) => m.caReserveCentimes);
  const caUpsellsTotal = somme((m) => m.caUpsellsCentimes);
  const caTotalCentimes = somme((m) => m.caTotalCentimes);
  const caPotentielCentimes = somme((m) => m.caPotentielCentimes);

  const hypotheses: string[] = [
    "Seules les réservations confirmées ou terminées sont comptées ; brouillons et annulations sont exclus.",
    "Le chiffre d'affaires d'un séjour est réparti au prorata des nuits de chaque mois.",
    "Le potentiel correspond aux nuits futures encore libres, valorisées au tarif moyen (ADR) du mois.",
  ];
  if (entree.blocages && entree.blocages.length > 0) {
    hypotheses.push(
      "Les nuits bloquées (travaux, propriétaire, import OTA) sont retirées du disponible.",
    );
  }
  if (upsellParSejourCentimes > 0) {
    hypotheses.push(
      `Les upsells sont projetés à ${(upsellParSejourCentimes / 100).toFixed(2)} € par séjour, rendement moyen observé sur ${sejoursHistoriques} séjour${sejoursHistoriques > 1 ? "s" : ""}.`,
    );
  } else {
    hypotheses.push(
      "Aucun historique d'upsells exploitable : la projection d'upsells reste nulle.",
    );
  }
  if (!aujourdHui) {
    hypotheses.push(
      "Sans date du jour, toutes les nuits du mois sont considérées comme vendables.",
    );
  }

  return {
    mois,
    nuitsDisponibles,
    nuitsReservees,
    nuitsRestantes,
    caReserveCentimes,
    caUpsellsCentimes: caUpsellsTotal,
    caTotalCentimes,
    caPotentielCentimes,
    tauxOccupation:
      nuitsDisponibles > 0 ? nuitsReservees / nuitsDisponibles : 0,
    adrCentimes:
      nuitsReservees > 0 ? arrondi(caReserveCentimes / nuitsReservees) : 0,
    revparCentimes:
      nuitsDisponibles > 0
        ? arrondi(caTotalCentimes / nuitsDisponibles)
        : 0,
    upsells: {
      sejoursHistoriques,
      caHistoriqueCentimes,
      parSejourCentimes: upsellParSejourCentimes,
      sejoursAvecUpsell,
      tauxAttache,
    },
    hypotheses,
  };
}

/**
 * Agrège des commandes d'upsells par réservation pour construire
 * l'historique attendu par `calculerPrevisionsRevenus`.
 */
export function agregerHistoriqueUpsells(
  commandes: readonly { reservationId: string; montantCentimes: number }[],
  sejours: number,
): HistoriqueUpsells {
  const parReservation = new Map<string, number>();
  for (const commande of commandes) {
    if (!Number.isInteger(commande.montantCentimes) || commande.montantCentimes <= 0) {
      continue;
    }
    parReservation.set(
      commande.reservationId,
      (parReservation.get(commande.reservationId) ?? 0) + commande.montantCentimes,
    );
  }
  const caUpsellsCentimes = [...parReservation.values()].reduce(
    (total, montant) => total + montant,
    0,
  );
  return {
    sejours: Math.max(0, sejours),
    caUpsellsCentimes,
    sejoursAvecUpsell: parReservation.size,
  };
}
