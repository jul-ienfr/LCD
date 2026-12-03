/**
 * Fenêtre d'accès d'un séjour — source UNIQUE (spec 008, T001).
 *
 * Un séjour n'autorise l'action sur le logement qu'entre `valideDe` et
 * `valideA`. Cette règle existait déjà pour le code de serrure
 * (`domain/acces-serrure.ts`) mais n'était appliquée nulle part ailleurs : le
 * jeton voyageur dure 60 jours, et les dates de réservation n'ont pas d'heure.
 *
 * Ce module est le seul endroit où la fenêtre se calcule. Les cinq chemins
 * (création, annulation, déplacement, clôture, prolongation) l'appellent.
 *
 * Domaine pur : aucune dépendance SvelteKit, Drizzle, HTTP.
 */

import { ErreurMetier } from "@/domain/erreurs";

/** Heures par défaut, alignées sur `acces-serrure.ts` : une seule vérité. */
export const HEURE_ARRIVEE_DEFAUT = "15:00";
export const HEURE_DEPART_DEFAUT = "11:00";

const FORMAT_JOUR = /^\d{4}-\d{2}-\d{2}$/;
const FORMAT_HEURE = /^([01]\d|2[0-3]):[0-5]\d$/;

export type MotifFenetre =
  | "normale"
  | "annulee"
  | "cloturee";

export interface Fenetre {
  /** Instant ISO de début de validité. */
  valideDe: string;
  /** Instant ISO de fin de validité. */
  valideA: string;
  /** Pourquoi l'action est refusée hors fenêtre. */
  motif: MotifFenetre;
}

/** Vue minimale d'une réservation : ce dont la fenêtre a besoin. */
export interface ReservationPourFenetre {
  debut: string;
  fin: string;
  statut: string;
}

/** Vue minimale d'un logement : seules les heures nous intéressent. */
export interface LogementPourFenetre {
  checkinHeure?: string | null;
  checkoutHeure?: string | null;
}

export interface CloturePourFenetre {
  /** Instant ISO du départ constaté. */
  finReelle: string;
}

/** Reformate `AAAA-MM-JJ` + `HH:MM` en ISO complet. */
function instant(jour: string, heure: string): string {
  if (!FORMAT_JOUR.test(jour)) {
    throw new ErreurMetier("DATE_INVALIDE", `Jour invalide : ${jour}.`);
  }
  if (!FORMAT_HEURE.test(heure)) {
    throw new ErreurMetier("DATE_INVALIDE", `Heure invalide : ${heure}.`);
  }
  return `${jour}T${heure}:00.000Z`;
}

/**
 * Calcule la fenêtre d'un séjour.
 *
 * Ordre de priorité, et pourquoi :
 * 1. **Annulée** : un séjour annulé n'autorise rien, même dans ses dates.
 *    Une annulation est un fait, pas une date.
 * 2. **Clôturée** : un départ signalé raccourcit la fenêtre à l'instant réel.
 *    C'est ce qui coupe l'accès à 14 h 01 plutôt qu'à la fin prévue.
 * 3. **Normale** : heures du logement, sinon les défauts.
 *
 * Les heures viennent du logement, jamais de la réservation : deux séjours du
 * même appartement ont les mêmes horaires d'arrivée et de départ.
 */
export function fenetreSejour(input: {
  reservation: ReservationPourFenetre;
  logement?: LogementPourFenetre;
  cloture?: CloturePourFenetre | null;
}): Fenetre {
  const { reservation, logement, cloture } = input;

  const valideDe = instant(
    reservation.debut,
    logement?.checkinHeure ?? HEURE_ARRIVEE_DEFAUT,
  );

  if (reservation.statut === "annulee") {
    // Bornes vides : la fenêtre est fermée quoi qu'il arrive.
    return { valideDe, valideA: valideDe, motif: "annulee" };
  }

  if (cloture) {
    const finReelle = cloture.finReelle;
    if (Number.isNaN(Date.parse(finReelle))) {
      throw new ErreurMetier(
        "DATE_INVALIDE",
        `Instant de clôture invalide : ${finReelle}.`,
      );
    }
    // Un départ signalé ne prolonge jamais un séjour : si `finReelle` est
    // postérieure à la fin prévue, on garde la fin prévue.
    const finPrevue = instant(
      reservation.fin,
      logement?.checkoutHeure ?? HEURE_DEPART_DEFAUT,
    );
    return {
      valideDe,
      valideA: finReelle < finPrevue ? finReelle : finPrevue,
      motif: "cloturee",
    };
  }

  const valideA = instant(
    reservation.fin,
    logement?.checkoutHeure ?? HEURE_DEPART_DEFAUT,
  );

  if (valideA <= valideDe) {
    throw new ErreurMetier(
      "DATE_INVALIDE",
      "Le départ doit être postérieur à l'arrivée.",
    );
  }

  return { valideDe, valideA, motif: "normale" };
}

/**
 * La fenêtre est-elle ouverte à l'instant donné ?
 *
 * Bornes **incluses** : à 11 h 00 le jour du départ, l'action est encore
 * autorisée ; à 11 h 01, non. C'est la règle telle qu'elle a été énoncée.
 */
export function fenetreOuverte(fenetre: Fenetre, maintenant: string): boolean {
  // Un séjour clôturé n'est pas fermé : il est raccourci. La comparaison aux
  // bornes suffit, et couvre les trois motifs. Un séjour annulé a des bornes
  // vides (`valideA = valideDe`), donc il reste fermé sans cas particulier.
  return fenetre.valideDe <= maintenant && maintenant <= fenetre.valideA;
}

/**
 * Un séjour autorise-t-il une **action** sur le logement maintenant ?
 *
 * C'est le prédicat que chaque route doit appeler avant toute commande. Il ne
 * dit rien des droits du profil : un opérateur peut avoir la capacité et être
 * hors fenêtre. Les deux conditions sont indépendantes.
 */
export function actionAutorisee(input: {
  reservation: ReservationPourFenetre;
  logement?: LogementPourFenetre;
  cloture?: CloturePourFenetre | null;
  maintenant: string;
}): { autorisee: boolean; motif: MotifFenetre | "hors_fenetre" } {
  const fenetre = fenetreSejour(input);
  if (fenetre.motif === "annulee") {
    // Un séjour annulé n'a pas de « hors fenêtre » : c'est un fait, pas une date.
    return { autorisee: false, motif: "annulee" };
  }
  if (!fenetreOuverte(fenetre, input.maintenant)) {
    return { autorisee: false, motif: fenetre.motif === "cloturee" ? "cloturee" : "hors_fenetre" };
  }
  return { autorisee: true, motif: "normale" };
}
