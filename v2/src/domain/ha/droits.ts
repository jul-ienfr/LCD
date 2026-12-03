/**
 * Résolution des droits Home Assistant (spec 008, T010).
 *
 * Une seule question : **cet acteur peut-il cette capacité sur ce logement,
 * maintenant ?** La réponse combine trois faits indépendants :
 *
 * 1. le profil (admin, gestionnaire, propriétaire, voyageur) ;
 * 2. le niveau de la capacité (lecture ou action) ;
 * 3. la fenêtre du séjour, pour un voyageur.
 *
 * Domaine pur : aucune base, aucun réseau. Les droits sont passés en paramètre.
 */

import { actionAutorisee, type Fenetre, fenetreSejour } from "@/domain/ha/fenetre";
import type { DefinitionCapacite } from "@/domain/ha/capacites";
import type { ReservationPourFenetre, LogementPourFenetre, CloturePourFenetre } from "@/domain/ha/fenetre";

export const PROFILS_HA = [
  "admin",
  "gestionnaire",
  "proprietaire",
  "voyageur",
] as const;
export type ProfilHa = (typeof PROFILS_HA)[number];

export interface DroitHa {
  profil: ProfilHa;
  niveau: "lecture" | "action";
  capacite: string;
  cible: string;
}

export type MotifRefusHa =
  | "non_autorise"
  | "capacite_inconnue"
  | "hors_fenetre"
  | "sejour_annule"
  | "sejour_cloture"
  | "droits_indisponibles";

export interface DemandeDroit {
  profil: ProfilHa;
  capacite: string;
  cible: string;
  /** Instant ISO de la décision. */
  maintenant: string;
  /** Droits accordés à cet acteur sur ce logement. */
  droits: readonly DroitHa[];
  /** Définition de la capacité, ou `undefined` si inconnue. */
  definition: DefinitionCapacite | undefined;
  /**
   * Séjour concerné. Obligatoire pour un voyageur ; absent pour un profil
   * permanent, qui n'est pas borné par un séjour.
   */
  sejour?: {
    reservation: ReservationPourFenetre;
    logement?: LogementPourFenetre;
    cloture?: CloturePourFenetre | null;
  } | null;
}

export interface DecisionDroit {
  autorise: boolean;
  motif: MotifRefusHa | "ok";
  /** Pourquoi le refus, en clair, destiné au journal. */
  explication?: string;
}

/** La capacité demande-t-elle une action sur le logement ? */
function niveauEffectif(definition: DefinitionCapacite): "lecture" | "action" {
  return definition.niveau ?? "action";
}

/**
 * Décide l'accès.
 *
 * Ordre volontaire : on vérifie d'abord que la capacité existe (sinon tout le
 * reste n'a pas de sens), puis le droit du profil, puis la fenêtre. Un refus
 * doit être explicable, pas seulement binaire.
 */
export function deciderDroit(demande: DemandeDroit): DecisionDroit {
  const { definition } = demande;
  if (!definition) {
    return {
      autorise: false,
      motif: "capacite_inconnue",
      explication: `Capacité inconnue : ${demande.capacite}.`,
    };
  }

  const niveau = niveauEffectif(definition);

  // 1. Le profil a-t-il cette capacité sur cette cible ?
  const droit = demande.droits.find(
    (d) =>
      d.profil === demande.profil &&
      d.capacite === demande.capacite &&
      d.cible === demande.cible,
  );
  if (!droit) {
    return {
      autorise: false,
      motif: "non_autorise",
      explication: `${demande.profil} n'a pas « ${demande.capacite} » sur « ${demande.cible} ».`,
    };
  }

  // 2. Le niveau du droit couvre-t-il celui de la capacité ?
  if (niveau === "action" && droit.niveau !== "action") {
    return {
      autorise: false,
      motif: "non_autorise",
      explication: `Droit en lecture seule sur « ${demande.capacite} ».`,
    };
  }

  // 3. Un voyageur est borné par sa fenêtre ; les autres non.
  if (demande.profil === "voyageur") {
    if (!demande.sejour) {
      return {
        autorise: false,
        motif: "non_autorise",
        explication: "Aucun séjour rattaché à ce jeton.",
      };
    }
    if (niveau === "action") {
      const decision = actionAutorisee({
        reservation: demande.sejour.reservation,
        logement: demande.sejour.logement,
        cloture: demande.sejour.cloture,
        maintenant: demande.maintenant,
      });
      if (!decision.autorisee) {
        return {
          autorise: false,
          motif: decision.motif as MotifRefusHa,
          explication:
            decision.motif === "hors_fenetre"
              ? "Hors du séjour : l'action sur le logement est fermée."
              : `Séjour ${decision.motif} : aucune action possible.`,
        };
      }
    }
    // Niveau lecture : autorisé hors fenêtre, c'est la règle (FR-004).
  }

  return { autorise: true, motif: "ok" };
}

/** Fenêtre calculée pour l'affichage, sans décision. */
export function fenetreDuSejour(sejour: NonNullable<DemandeDroit["sejour"]>): Fenetre {
  return fenetreSejour({
    reservation: sejour.reservation,
    logement: sejour.logement,
    cloture: sejour.cloture,
  });
}
