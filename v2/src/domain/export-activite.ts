/**
 * Export mensuel d'activité par logement (spec 011, FR-016, T042).
 *
 * Module pur : pour chaque logement actif, sur un mois civil, calcule les
 * nuitées vendues et les revenus d'hébergement avec les mêmes règles que les
 * statistiques (séjours à cheval découpés par nuit, brouillons et annulations
 * exclus), et porte le numéro d'enregistrement du logement. Format CSV daté
 * (la revérification du format autorité, T002, reste ouverte).
 */

import { calculerIndicateurs, type ReservationStat } from "./statistiques";

export const COLONNES_ACTIVITE = [
  "periode",
  "logement_code",
  "logement_nom",
  "numero_enregistrement",
  "nuitees",
  "revenus_eur",
] as const;

export interface LigneActiviteLogement {
  code: string;
  nom: string;
  numeroEnregistrement: string | null;
  nuitees: number;
  revenusCentimes: number;
}

export interface EntreeActivite {
  /** Premier jour du mois inclus (AAAA-MM-JJ). */
  debut: string;
  /** Premier jour du mois suivant, exclus. */
  fin: string;
  logements: readonly {
    id: string;
    code: string;
    nom: string;
    numeroEnregistrement: string | null;
  }[];
  reservations: readonly ReservationStat[];
}

export function construireLignesActivite(
  entree: EntreeActivite,
): LigneActiviteLogement[] {
  return [...entree.logements]
    .sort((a, b) => a.code.localeCompare(b.code))
    .map((logement) => {
      const indicateurs = calculerIndicateurs({
        periode: { debut: entree.debut, fin: entree.fin },
        logementsActifs: 1,
        reservations: entree.reservations.filter(
          (reservation) => reservation.logementId === logement.id,
        ),
      });
      return {
        code: logement.code,
        nom: logement.nom,
        numeroEnregistrement: logement.numeroEnregistrement,
        nuitees: indicateurs.nuitsVendues,
        revenusCentimes: indicateurs.caCentimes,
      };
    });
}
