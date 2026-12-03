/**
 * Qui peut poser ou retirer un blocage (spec 008, US6 bis / FR-010 sexies).
 *
 * Règle énoncée par le métier : un blocage peut être posé par un gestionnaire,
 * un administrateur ou le propriétaire — jamais par un voyageur. Retirer :
 * l'auteur, un administrateur, ou le propriétaire du logement concerné.
 *
 * Domaine pur : aucun accès base, aucun réseau. Les faits sont passés en
 * paramètre.
 */

import { ErreurMetier } from "@/domain/erreurs";

export type ProfilBlocage = "admin" | "gestionnaire" | "proprietaire";

/** Ce que l'appelant sait de son propre périmètre. */
export interface DemandeurBlocage {
  profil: ProfilBlocage;
  acteur: string;
  /** Logements du périmètre (gestionnaire) ou possédés (propriétaire). */
  logementsAutorises: readonly string[];
  /** L'acteur administre tout le tenant. */
  toutLeTenant: boolean;
}

export interface BlocagePourPolitique {
  logementId: string;
  source: string;
  acteurId: string | null;
}

export interface DecisionBlocage {
  autorise: boolean;
  motif: "ok" | "non_autorise" | "source_ota" | "pas_auteur";
}

/** Peut-on poser un blocage sur ce logement ? */
export function peutPoserBlocage(
  demandeur: DemandeurBlocage,
  logementId: string,
): DecisionBlocage {
  if (demandeur.toutLeTenant || demandeur.profil === "admin") {
    return { autorise: true, motif: "ok" };
  }
  if (
    demandeur.profil === "gestionnaire" ||
    demandeur.profil === "proprietaire"
  ) {
    // Aujourd'hui un gestionnaire agit sur tout le tenant (pas de découpage
    // par zone dans la session) ; un propriétaire, sur ses logements. La liste
    // vide d'un gestionnaire ne signifie donc PAS « aucun droit », alors que
    // celle d'un propriétaire signifie « aucun logement ».
    if (demandeur.profil === "gestionnaire") {
      return { autorise: true, motif: "ok" };
    }
    return demandeur.logementsAutorises.includes(logementId)
      ? { autorise: true, motif: "ok" }
      : { autorise: false, motif: "non_autorise" };
  }
  return { autorise: false, motif: "non_autorise" };
}

/**
 * Peut-on retirer ce blocage ?
 *
 * Deux règles distinctes, et elles ne se confondent pas :
 *
 * 1. **La source d'abord.** Un blocage OTA n'est jamais retiré à la main : il
 *    disparaît quand son flux ICS le retire. L'effacer ici le ferait revenir au
 *    prochain import, et le logement serait vendu pendant que l'OTA le croit
 *    occupé.
 * 2. **L'auteur ou l'administrateur ensuite.** Un propriétaire ne retire que
 *    ses propres blocages, ou ceux d'un logement qu'il possède s'il n'y a pas
 *    d'auteur (blocage historique).
 */
export function peutRetirerBlocage(
  demandeur: DemandeurBlocage,
  blocage: BlocagePourPolitique,
): DecisionBlocage {
  if (blocage.source !== "manuel") {
    return { autorise: false, motif: "source_ota" };
  }
  if (demandeur.toutLeTenant || demandeur.profil === "admin") {
    return { autorise: true, motif: "ok" };
  }
  if (demandeur.profil === "gestionnaire") {
    // Un gestionnaire ne retire pas le blocage d'un autre gestionnaire : la
    // trace de qui a bloqué un logement doit rester fiable.
    if (blocage.acteurId && blocage.acteurId !== demandeur.acteur) {
      return { autorise: false, motif: "pas_auteur" };
    }
    return { autorise: true, motif: "ok" };
  }
  if (demandeur.profil === "proprietaire") {
    return demandeur.logementsAutorises.includes(blocage.logementId)
      ? { autorise: true, motif: "ok" }
      : { autorise: false, motif: "non_autorise" };
  }
  return { autorise: false, motif: "non_autorise" };
}

/** Refus explicite, pour que la route le rende sans ambiguïté. */
export function exigerBlocageAutorise(decision: DecisionBlocage): void {
  if (decision.autorise) return;
  if (decision.motif === "source_ota") {
    throw new ErreurMetier(
      "BLOCAGE_OTA",
      "Un blocage venu d'une plateforme ne se retire pas à la main : " +
        "il disparaît quand son flux le retire.",
    );
  }
  if (decision.motif === "pas_auteur") {
    throw new ErreurMetier(
      "BLOCAGE_INVALIDE",
      "Ce blocage a été posé par quelqu'un d'autre.",
    );
  }
  throw new ErreurMetier(
    "BLOCAGE_INVALIDE",
    "Ce logement n'est pas dans votre périmètre.",
  );
}
