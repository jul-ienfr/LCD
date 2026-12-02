/**
 * Politique d'ouverture — décision pure, spec 007.
 *
 * Aucune dépendance : ni base, ni réseau, ni horloge implicite. Tout ce qui
 * décide est passé en argument, ce qui rend les six motifs testables sans
 * infrastructure.
 *
 * La séquence du contrat (`contracts/ouverture.contract.md`) est un ordre, et
 * cet ordre est une exigence de sécurité : aucun appel réseau ne doit être
 * possible sans que l'autorisation ait été établie.
 */

import type {
  IssueOuverture,
  MotifRefus,
  PorteResolue,
} from "./porte";

export interface Decision {
  issue: IssueOuverture;
  motif: MotifRefus | "";
}

/**
 * Décide avant tout appel réseau.
 *
 * @param resolution `null` quand le couple (logement, porte) n'a pas été
 *   trouvé : porte inexistante, inactive, ou logement non autorisé. La
 *   résolution ne distingue pas les trois cas pour ne pas révéler à un
 *   logement l'existence d'une porte qui ne le concerne pas.
 */
export function deciderAvantAppel(
  resolution: PorteResolue | null,
  confirme: boolean,
): Decision {
  // 1. La confirmation est vérifiée avant tout, même avant l'existence : un
  //    appel non confirmé ne doit rien révéler et ne rien enregistrer de plus.
  if (!confirme) {
    return { issue: "refused", motif: "confirmation_requise" };
  }

  // 2. Autorisation et existence, indistinguables de l'extérieur.
  if (resolution === null) {
    return { issue: "refused", motif: "non_autorise" };
  }

  if (!resolution.porte.actif) {
    return { issue: "refused", motif: "porte_inactive" };
  }

  return { issue: "performed", motif: "" };
}

/**
 * Traduit la réponse de Home Assistant en motif LCD (contrat §Motifs).
 *
 * Un motif inconnu ne devient jamais « exécuté » : il est refusé. C'est le
 * sens de « fermer par défaut » appliqué à la réponse d'un tiers.
 */
export function motifDepuisReponseHa(reponse: unknown): MotifRefus | "" {
  if (typeof reponse !== "string") return "garde_refusee";
  const valeur = reponse.trim().toLowerCase();
  if (valeur === "" || valeur === "ok" || valeur === "performed") return "";
  if (valeur === "cooldown_active") return "cooldown_active";
  if (valeur === "confirmation_requise") return "confirmation_requise";
  if (valeur === "non_autorise") return "non_autorise";
  if (valeur === "porte_inconnue") return "porte_inconnue";
  if (valeur === "porte_inactive") return "porte_inactive";
  // `disabled`, `outside_schedule`, et tout ce qu'on ne connaît pas.
  return "garde_refusee";
}

/** Une résolution sans site joignable ne peut pas aboutir (FR-010). */
export function motifSansBox(): MotifRefus {
  return "box_injoignable";
}
