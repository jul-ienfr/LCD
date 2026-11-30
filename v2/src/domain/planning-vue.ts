// FR-057 — vue multi-biens et déplacement d'un séjour.
// Fonctions pures : la grille et la validation sont testables sans UI/DB.

import { ajouterJours, dateIsoValide, joursDuMois } from "./calendrier";
import { nuitsSejour, sejourValide, sejoursSeChevauchent } from "./planning";

export interface ReservationPlanning {
  id: string;
  logementId: string;
  ref: string;
  debut: string;
  fin: string;
  statut: string;
}

export interface BlocagePlanning {
  id: string;
  logementId: string;
  debut: string;
  fin: string;
}

export interface CellulePlanning {
  date: string;
  /** Séjours couvrant la date, triés par début puis référence. */
  reservations: ReservationPlanning[];
  bloquee: boolean;
}

export interface LignePlanning {
  logementId: string;
  nom: string;
  code: string;
  cellules: CellulePlanning[];
}

export interface LogementPlanning {
  id: string;
  nom: string;
  code: string;
}

/**
 * Construit une ligne par logement, avec une cellule par jour du mois.
 * Un séjour occupe les dates [debut, fin) ; un blocage rend la journée
 * indisponible sans masquer les séjours déjà confirmés.
 */
export function construireVueMultiBiens(
  mois: string,
  logements: readonly LogementPlanning[],
  reservations: readonly ReservationPlanning[],
  blocages: readonly BlocagePlanning[],
): LignePlanning[] {
  const jours = joursDuMois(mois);
  return logements.map((logement) => {
    const sejours = reservations
      .filter((entree) => entree.logementId === logement.id)
      .slice()
      .sort((a, b) => a.debut.localeCompare(b.debut) || a.ref.localeCompare(b.ref));
    const indisponibilites = blocages.filter(
      (entree) => entree.logementId === logement.id,
    );
    return {
      logementId: logement.id,
      nom: logement.nom,
      code: logement.code,
      cellules: jours.map((date) => ({
        date,
        reservations: sejours.filter(
          (sejour) => sejour.debut <= date && date < sejour.fin,
        ),
        bloquee: indisponibilites.some(
          (blocage) => blocage.debut <= date && date < blocage.fin,
        ),
      })),
    };
  });
}

export type MotifDeplacement = "dates_invalides" | "chevauchement" | "blocage";

export interface ResultatDeplacement {
  ok: boolean;
  debut: string;
  fin: string;
  motif?: MotifDeplacement;
}

/**
 * Déplace un séjour en conservant sa durée : le nouveau début fixe la
 * nouvelle fin. Refuse une date invalide, un chevauchement avec un autre
 * séjour du même logement ou une indisponibilité (blocage OTA).
 * Le séjour déplacé est exclu de la comparaison avec lui-même.
 */
export function validerDeplacement(input: {
  reservation: Pick<ReservationPlanning, "id" | "logementId" | "debut" | "fin">;
  nouveauDebut: string;
  reservations: readonly ReservationPlanning[];
  blocages: readonly BlocagePlanning[];
}): ResultatDeplacement {
  const { reservation, nouveauDebut } = input;
  if (
    !sejourValide(reservation.debut, reservation.fin) ||
    !dateIsoValide(nouveauDebut)
  ) {
    return { ok: false, debut: nouveauDebut, fin: "", motif: "dates_invalides" };
  }
  const nuits = nuitsSejour(reservation.debut, reservation.fin);
  const nouvelleFin = ajouterJours(nouveauDebut, nuits);
  if (!sejourValide(nouveauDebut, nouvelleFin)) {
    return {
      ok: false,
      debut: nouveauDebut,
      fin: nouvelleFin,
      motif: "dates_invalides",
    };
  }

  const chevauchement = input.reservations.some(
    (autre) =>
      autre.id !== reservation.id &&
      autre.logementId === reservation.logementId &&
      autre.statut !== "annulee" &&
      sejoursSeChevauchent(autre.debut, autre.fin, nouveauDebut, nouvelleFin),
  );
  if (chevauchement) {
    return {
      ok: false,
      debut: nouveauDebut,
      fin: nouvelleFin,
      motif: "chevauchement",
    };
  }

  const bloque = input.blocages.some(
    (blocage) =>
      blocage.logementId === reservation.logementId &&
      sejoursSeChevauchent(
        blocage.debut,
        blocage.fin,
        nouveauDebut,
        nouvelleFin,
      ),
  );
  if (bloque) {
    return {
      ok: false,
      debut: nouveauDebut,
      fin: nouvelleFin,
      motif: "blocage",
    };
  }

  return { ok: true, debut: nouveauDebut, fin: nouvelleFin };
}
