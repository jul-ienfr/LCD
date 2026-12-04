/**
 * Politiques de facturation d'une prolongation (spec 008, US6 ter).
 *
 * Trois politiques, choisies par logement. Le défaut est `grille_courante` :
 * c'est la seule qui se calcule avec les données existantes, et elle évite
 * qu'un voyageur ayant réservé en basse saison prolonge en haute saison au
 * tarif d'origine.
 *
 * Domaine pur : aucun accès base, aucun réseau. Les prix sont passés en
 * paramètre.
 */

import { ErreurMetier } from "@/domain/erreurs";
import { ajouterJours } from "@/domain/calendrier";

export const POLITIQUES_PROLONGATION = [
  "grille_courante",
  "pleine_nuit",
  "degressif",
] as const;

export type PolitiqueProlongation = (typeof POLITIQUES_PROLONGATION)[number];

export const REMISE_BP_DEFAUT = 1000; // 10 %
export const REMISE_BP_MAX = 5000; // 50 %

export interface ReservationPourPrix {
  /** Date de début, `AAAA-MM-JJ`. */
  debut: string;
  /** Date de fin, exclusive. */
  fin: string;
  /** Montant total payé, pour le prix moyen d'une nuit. */
  montantCentimes: number;
}

export interface LogementPourPrix {
  prolongationPolitique?: string | null;
  prolongationRemiseBp?: number | null;
}

export interface DetailNuit {
  date: string;
  prixCentimes: number;
}

export interface Prolongation {
  politique: PolitiqueProlongation;
  nuits: number;
  montantAjouteCentimes: number;
  detail: DetailNuit[];
}

/** Nombre de nuits entre deux dates (fin exclusive). */
export function nuitsEntre(debut: string, fin: string): number {
  const ms =
    new Date(`${fin}T00:00:00Z`).getTime() -
    new Date(`${debut}T00:00:00Z`).getTime();
  return Math.round(ms / 86_400_000);
}

/** Politique effective d'un logement, avec défaut et validation. */
export function politiqueDe(
  logement: LogementPourPrix | undefined,
): PolitiqueProlongation {
  const valeur = logement?.prolongationPolitique;
  if (valeur === null || valeur === undefined) return "grille_courante";
  if (!(POLITIQUES_PROLONGATION as readonly string[]).includes(valeur)) {
    throw new ErreurMetier(
      "POLITIQUE_INVALIDE",
      `Politique de prolongation inconnue : ${valeur}.`,
    );
  }
  return valeur as PolitiqueProlongation;
}

/** Remise effective, bornée à 50 %. */
export function remiseBpDe(logement: LogementPourPrix | undefined): number {
  const valeur = logement?.prolongationRemiseBp ?? REMISE_BP_DEFAUT;
  if (!Number.isInteger(valeur) || valeur < 0 || valeur > REMISE_BP_MAX) {
    throw new ErreurMetier(
      "POLITIQUE_INVALIDE",
      `Remise de prolongation invalide : ${valeur} (attendu 0..${REMISE_BP_MAX}).`,
    );
  }
  return valeur;
}

/**
 * Valide un choix saisi par un acteur, avant écriture.
 *
 * Une remise `null` signifie « défaut » : on ne stocke pas une valeur nulle
 * qui rendrait le calcul ambigu. Un acteur peut régler la remise d'avance
 * même en `grille_courante` — changer de politique ne doit pas lui faire
 * ressaisir le nombre.
 */
export function validerPolitique(input: {
  politique: string;
  remiseBp: number | null;
}): { politique: PolitiqueProlongation; remiseBp: number } {
  if (
    !(POLITIQUES_PROLONGATION as readonly string[]).includes(input.politique)
  ) {
    throw new ErreurMetier(
      "POLITIQUE_INVALIDE",
      `Politique de prolongation inconnue : ${input.politique}.`,
    );
  }
  const remise = input.remiseBp ?? REMISE_BP_DEFAUT;
  if (!Number.isInteger(remise) || remise < 0 || remise > REMISE_BP_MAX) {
    throw new ErreurMetier(
      "POLITIQUE_INVALIDE",
      `Remise invalide : ${remise} (attendu 0..${REMISE_BP_MAX}).`,
    );
  }
  return {
    politique: input.politique as PolitiqueProlongation,
    remiseBp: remise,
  };
}

/**
 * Calcule le prix des nuits ajoutées.
 *
 * `prixGrille` associe une date (`AAAA-MM-JJ`) à son prix. Une date absente
 * fait échouer le calcul : on ne reporte pas le prix d'une autre nuit, sinon
 * une prolongation en haute saison se facturerait au tarif d'une nuit creuse.
 */
export function calculerProlongation(input: {
  reservation: ReservationPourPrix;
  logement?: LogementPourPrix;
  nuitsSupplementaires: number;
  /** Prix de la grille, indexé par date `AAAA-MM-JJ`. */
  prixGrille: ReadonlyMap<string, number>;
}): Prolongation {
  const { reservation, logement, nuitsSupplementaires, prixGrille } = input;

  if (!Number.isInteger(nuitsSupplementaires) || nuitsSupplementaires <= 0) {
    throw new ErreurMetier(
      "PROLONGATION_INVALIDE",
      "Le nombre de nuits supplémentaires doit être un entier positif.",
    );
  }

  const politique = politiqueDe(logement);

  // Dates ajoutées : à partir de la fin existante (exclusive).
  const dates: string[] = [];
  for (let i = 0; i < nuitsSupplementaires; i += 1) {
    dates.push(ajouterJours(reservation.fin, i));
  }

  // `pleine_nuit` ne lit PAS la grille : son prix vient du montant de la
  // réservation. Exiger une grille pour elle ferait échouer une prolongation
  // qui n'en a aucun besoin — le logement sans tarif saisi refuserait alors
  // la seule politique qui ne dépend pas des tarifs.
  const besoinGrille = politique !== "pleine_nuit";

  const prixDesDates: number[] = [];
  for (const date of dates) {
    const prix = prixGrille.get(date);
    if (prix === undefined) {
      if (!besoinGrille) {
        prixDesDates.push(0);
        continue;
      }
      throw new ErreurMetier(
        "PRIX_INDISPONIBLE",
        `Aucun prix pour la nuit du ${date}.`,
      );
    }
    if (!Number.isInteger(prix) || prix < 0) {
      throw new ErreurMetier(
        "PRIX_INDISPONIBLE",
        `Prix invalide pour la nuit du ${date}.`,
      );
    }
    prixDesDates.push(prix);
  }

  const detail = dates.map((date, i) => ({
    date,
    prixCentimes: prixDesDates[i]!,
  }));

  if (politique === "grille_courante") {
    const montant = prixDesDates.reduce((total, p) => total + p, 0);
    return { politique, nuits: nuitsSupplementaires, montantAjouteCentimes: montant, detail };
  }
  if (politique === "pleine_nuit") {
    // Prix MOYEN de la réservation : le modèle ne stocke qu'un montant
    // total, pas le détail par nuit. L'écran doit l'annoncer ainsi.
    const nuitsOrigine = nuitsEntre(reservation.debut, reservation.fin);
    if (nuitsOrigine <= 0) {
      throw new ErreurMetier(
        "PROLONGATION_INVALIDE",
        "Réservation d'origine sans nuit : prix moyen incalculable.",
      );
    }
    const prixMoyen = Math.round(reservation.montantCentimes / nuitsOrigine);
    return {
      politique,
      nuits: nuitsSupplementaires,
      montantAjouteCentimes: prixMoyen * nuitsSupplementaires,
      detail: dates.map((date) => ({ date, prixCentimes: prixMoyen })),
    };
  }
  // `politiqueDe` a déjà validé la valeur : il ne reste que « degressif ».
  const remise = remiseBpDe(logement);
  const facteur = (10_000 - remise) / 10_000;
  const detailRemise = dates.map((date, i) => ({
    date,
    prixCentimes: Math.round(prixDesDates[i]! * facteur),
  }));
  const montant = detailRemise.reduce((total, d) => total + d.prixCentimes, 0);
  return { politique, nuits: nuitsSupplementaires, montantAjouteCentimes: montant, detail: detailRemise };
}
