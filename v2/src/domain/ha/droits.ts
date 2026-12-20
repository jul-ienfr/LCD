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
import type { Bornes, DefinitionCapacite } from "@/domain/ha/capacites";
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
  /**
   * Bornes propres à ce droit, plus étroites que celles de la capacité.
   * Ex. le propriétaire borne la clim à 18–24 alors que la capacité va de 16
   * à 30. Un `limites` plus LARGE ne l'élargit jamais : il ne peut que
   * restreindre (voir `bornesEffectives`).
   */
  limites?: Bornes;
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
  /** Bornes à appliquer à la valeur, quand la décision autorise. */
  bornes?: Bornes;
}

/** La capacité demande-t-elle une action sur le logement ? */
function niveauEffectif(definition: DefinitionCapacite): "lecture" | "action" {
  return definition.niveau ?? "action";
}

/**
 * Profil effectif pour la table de droits (spec 008, T012).
 *
 * L'administrateur n'a pas de ligne à lui : son périmètre est le tenant
 * entier, décidé par la route. Il hérite de la matrice du gestionnaire, sans
 * qu'aucun droit ne soit écrit en base. Centraliser cette règle évite que la
 * route et le dépôt répondent deux choses différentes.
 */
export function profilEffectif(profil: ProfilHa): ProfilHa {
  return profil === "admin" ? "gestionnaire" : profil;
}

/**
 * Droits par DÉFAUT pour un logement (spec 008, FR-012).
 *
 * Sans cette table, `droits_ha` reste vide et **toute commande est refusée** :
 * une fonction qui réfuse toujours n'est pas sûre, elle est inutilisable.
 *
 * Ces droits sont un point de départ, pas une loi : un administrateur peut les
 * retirer, et une ligne de `droits_ha` les remplace alors. Ce module ne les
 * écrit pas en base — c'est le dépôt qui les fusionne, pour que la lecture
 * d'un droit explicite reste la seule chose qui décide.
 *
 * La matrice suit les histoires de la spec :
 *
 * | Capacité | gestionnaire | propriétaire | voyageur |
 * |---|---|---|---|
 * | `lire_etat` | action | lecture | lecture |
 * | `consigne_clim` / `chauffage` | action | lecture | action |
 * | `lumieres` / `scenario` | action | — | action |
 * | `ouvrir_porte` | action | — | action |
 *
 * Deux refus volontaires :
 *
 * 1. **Le propriétaire n'ouvre pas la porte.** Il n'est pas sur place, et une
 *    ouverture à distance depuis son compte serait impossible à démêler d'un
 *    voyageur. La serrure reste un geste de terrain.
 * 2. **Le propriétaire n'éteint pas les lumières.** Il consulte et borne ; il
 *    ne pilote pas le séjour de quelqu'un d'autre.
 */
export const CIBLES_PAR_DEFAUT = [
  "clim_salon",
  "chauffage_salon",
  "hall",
  "scene_arrivee",
] as const;

export function droitsParDefaut(logementId: string): DroitHa[] {
  void logementId;
  const droits: DroitHa[] = [];
  const ajouter = (
    profil: ProfilHa,
    niveau: "lecture" | "action",
    capacite: string,
    cibles: readonly string[],
    limites?: Bornes,
  ) => {
    for (const cible of cibles) {
      droits.push(
        limites
          ? { profil, niveau, capacite, cible, limites }
          : { profil, niveau, capacite, cible },
      );
    }
  };

  const toutes = CIBLES_PAR_DEFAUT;
  const consignes = ["clim_salon", "chauffage_salon"] as const;
  const lumieres = ["hall"] as const;

  // Gestionnaire : tout, sur tout.
  ajouter("gestionnaire", "action", "lire_etat", toutes);
  ajouter("gestionnaire", "action", "consigne_clim", toutes);
  ajouter("gestionnaire", "action", "consigne_chauffage", toutes);
  ajouter("gestionnaire", "action", "lumieres", toutes);
  ajouter("gestionnaire", "action", "ouvrir_porte", toutes);
  ajouter("gestionnaire", "action", "scenario", toutes);

  // Propriétaire : lecture partout, et consignes ACTION bornées. La capacité
  // va de 16 à 30 ; il est borné à 18–24 pour la clim, 16–21 pour le
  // chauffage. Il « pose des bornes » au sens de la spec : son propre réglage
  // reste dans une fourchette étroite. Ni porte, ni lumières.
  ajouter("proprietaire", "lecture", "lire_etat", toutes);
  ajouter("proprietaire", "action", "consigne_clim", consignes, {
    min: 18,
    max: 24,
  });
  ajouter("proprietaire", "action", "consigne_chauffage", consignes, {
    min: 16,
    max: 21,
  });

  // Voyageur : lecture toujours, actions bornées par sa fenêtre.
  ajouter("voyageur", "lecture", "lire_etat", toutes);
  ajouter("voyageur", "action", "consigne_clim", toutes);
  ajouter("voyageur", "action", "consigne_chauffage", toutes);
  ajouter("voyageur", "action", "lumieres", toutes);
  ajouter("voyageur", "action", "ouvrir_porte", toutes);
  ajouter("voyageur", "action", "scenario", toutes);

  return droits;
}

/**
 * Retire les droits explicitement désactivés.
 *
 * Un retrait est une ligne `actif = false` : elle ne peut pas être simplement
 * ignorée, sinon le droit par défaut réapparaîtrait et l'écran afficherait une
 * action que la décision refuse. Le retrait gagne sur le défaut.
 */
export function appliquerRetraits(
  droits: readonly DroitHa[],
  retires: readonly { capacite: string; cible: string }[],
): DroitHa[] {
  const cles = new Set(retires.map((r) => `${r.capacite}:${r.cible}`));
  return droits.filter((d) => !cles.has(`${d.capacite}:${d.cible}`));
}

/** Fusionne droits explicites et défauts : l'explicite gagne toujours. */
export function droitsEffectifs(
  explicites: readonly DroitHa[],
  defauts: readonly DroitHa[],
  profil: ProfilHa,
): DroitHa[] {
  const cle = (d: DroitHa) => `${d.capacite}:${d.cible}`;
  const duProfil = new Map<string, DroitHa>();
  for (const droit of defauts) {
    if (droit.profil === profil) duProfil.set(cle(droit), droit);
  }
  for (const droit of explicites) {
    if (droit.profil === profil) duProfil.set(cle(droit), droit);
  }
  return [...duProfil.values()];
}

/**
 * Bornes effectives d'une commande : celles de la capacité, RÉTRÉCIES par
 * celles du droit. Jamais élargies.
 *
 * Pourquoi jamais élargies : une ligne `droits_ha` est écrite par un
 * administrateur, mais elle peut être ancienne. Si elle portait `max: 40` sur
 * une capacité née à 30, l'honorer ouvrirait l'action au-delà du domaine —
 * exactement ce qu'une table de droits ne doit pas pouvoir faire.
 */
export function bornesEffectives(
  capacite: Bornes | undefined,
  droit: Bornes | undefined,
): Bornes | undefined {
  if (!capacite && !droit) return undefined;
  const min =
    capacite?.min !== undefined && droit?.min !== undefined
      ? Math.max(capacite.min, droit.min)
      : (capacite?.min ?? droit?.min);
  const max =
    capacite?.max !== undefined && droit?.max !== undefined
      ? Math.min(capacite.max, droit.max)
      : (capacite?.max ?? droit?.max);
  return { ...(min !== undefined ? { min } : {}), ...(max !== undefined ? { max } : {}) };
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

  // 2 bis. Bornes du droit : elles restreignent, jamais n'élargissent.
  // Le contrôle de valeur de `CommanderHa` utilise ces bornes ; on les expose
  // ici pour que l'appelant ne recalcule pas la règle à sa façon.
  const bornes = bornesEffectives(definition.bornes, droit.limites);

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

  return { autorise: true, motif: "ok", bornes };
}

/** Fenêtre calculée pour l'affichage, sans décision. */
export function fenetreDuSejour(sejour: NonNullable<DemandeDroit["sejour"]>): Fenetre {
  return fenetreSejour({
    reservation: sejour.reservation,
    logement: sejour.logement,
    cloture: sejour.cloture,
  });
}
