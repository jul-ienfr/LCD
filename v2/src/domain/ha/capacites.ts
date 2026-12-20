/**
 * Capacités Home Assistant — décrites en DONNÉES (spec 008, D6 / FR-012).
 *
 * Une capacité dit : quel service HA appeler, sur quelle valeur, avec quelles
 * bornes, et comment vérifier que l'effet a eu lieu. Le code ne connaît que le
 * moteur ; ajouter « volets » est un ajout de fichier, pas une modification
 * dans quatre couches.
 *
 * Ce module est pur : il valide une définition, il ne lit ni fichier ni base.
 * Le chargement du YAML appartient à l'infrastructure.
 */

import { ErreurMetier } from "@/domain/erreurs";

export const TYPES_VALEUR = ["nombre", "booleen", "choix"] as const;
export type TypeValeur = (typeof TYPES_VALEUR)[number];

export const NIVEAUX = ["lecture", "action"] as const;
export type Niveau = (typeof NIVEAUX)[number];

export interface Bornes {
  min?: number;
  max?: number;
  pas?: number;
}

export interface Verification {
  /** Attribut HA à relire après la commande. */
  lecture: string;
  /** Écart toléré entre la valeur demandée et la valeur relue. */
  tolerance?: number;
  /** Délai avant relecture, en secondes. */
  delaiS?: number;
}

export interface Quota {
  max: number;
  fenetreS: number;
}

export interface DefinitionCapacite {
  /** `climate`, `light`, `script`… */
  domaine: string;
  /** `set_temperature`, `turn_on`… */
  service: string;
  /** Attribut porté par la valeur, si la capacité en attend un. */
  attribut?: string;
  type: TypeValeur;
  /** Valeurs acceptées pour `type: choix`. */
  choix?: readonly string[];
  bornes?: Bornes;
  verification?: Verification;
  quota?: Quota;
  /** `action` par défaut : une capacité qui n'écrit rien doit le dire. */
  niveau?: Niveau;
}

export const CAPACITES_PAR_DEFAUT: Record<string, DefinitionCapacite> = {
  lire_etat: {
    domaine: "homeassistant",
    service: "lire",
    type: "choix",
    choix: [],
    niveau: "lecture",
  },
  consigne_clim: {
    domaine: "climate",
    service: "set_temperature",
    attribut: "temperature",
    type: "nombre",
    bornes: { min: 16, max: 30, pas: 0.5 },
    verification: { lecture: "temperature", tolerance: 0.5, delaiS: 10 },
    quota: { max: 10, fenetreS: 3600 },
    niveau: "action",
  },
  consigne_chauffage: {
    domaine: "climate",
    service: "set_temperature",
    attribut: "temperature",
    type: "nombre",
    bornes: { min: 14, max: 24, pas: 0.5 },
    verification: { lecture: "temperature", tolerance: 0.5, delaiS: 10 },
    quota: { max: 10, fenetreS: 3600 },
    niveau: "action",
  },
  lumieres: {
    domaine: "light",
    service: "turn_on",
    type: "booleen",
    verification: { lecture: "state", delaiS: 5 },
    quota: { max: 60, fenetreS: 3600 },
    niveau: "action",
  },
  ouvrir_porte: {
    domaine: "script",
    service: "unlock_garde",
    type: "booleen",
    quota: { max: 20, fenetreS: 3600 },
    niveau: "action",
  },
  // Les scènes sont nommées par le logement ; la liste réelle vient de
  // `capacites.yaml` sur la box. Ici on ne fixe que le TYPE, avec une liste
  // vide qui signifie « valeurs fournies par la configuration locale ».
  scenario: {
    domaine: "script",
    service: "scene",
    attribut: "scene",
    type: "choix",
    choix: [],
    quota: { max: 20, fenetreS: 3600 },
    niveau: "action",
  },
};

const MOTIF_DOMAINE = /^[a-z_][a-z0-9_]*$/;
const MOTIF_SERVICE = /^[a-z_][a-z0-9_]*$/;

/**
 * Valide une définition de capacité.
 *
 * Refuse tout ce qui ressemblerait à un `entity_id` (`light.salon`) ou à un
 * `domaine.service` libre : c'est l'invariant qui empêche LCD de devenir un
 * accès root à HA (FR-013).
 */
export function validerCapacite(
  cle: string,
  definition: DefinitionCapacite,
): DefinitionCapacite {
  if (!MOTIF_DOMAINE.test(definition.domaine)) {
    throw new ErreurMetier(
      "CAPACITE_INVALIDE",
      `Domaine invalide pour « ${cle} » : ${definition.domaine}.`,
    );
  }
  if (!MOTIF_SERVICE.test(definition.service)) {
    throw new ErreurMetier(
      "CAPACITE_INVALIDE",
      `Service invalide pour « ${cle} » : ${definition.service}.`,
    );
  }
  if (!TYPES_VALEUR.includes(definition.type)) {
    throw new ErreurMetier(
      "CAPACITE_INVALIDE",
      `Type de valeur inconnu pour « ${cle} » : ${definition.type}.`,
    );
  }
  if (
    definition.niveau !== undefined &&
    !(NIVEAUX as readonly string[]).includes(definition.niveau)
  ) {
    throw new ErreurMetier(
      "CAPACITE_INVALIDE",
      `Niveau inconnu pour « ${cle} » : ${definition.niveau}.`,
    );
  }
  if (definition.type === "choix") {
    if (!Array.isArray(definition.choix)) {
      throw new ErreurMetier(
        "CAPACITE_INVALIDE",
        `Une capacité « choix » doit lister ses valeurs : ${cle}.`,
      );
    }
  }
  const bornes = definition.bornes;
  if (bornes) {
    if (
      bornes.min !== undefined &&
      bornes.max !== undefined &&
      bornes.min >= bornes.max
    ) {
      throw new ErreurMetier(
        "CAPACITE_INVALIDE",
        `Bornes incohérentes pour « ${cle} » : ${bornes.min} ≥ ${bornes.max}.`,
      );
    }
  }
  if (definition.quota) {
    if (definition.quota.max <= 0 || definition.quota.fenetreS <= 0) {
      throw new ErreurMetier(
        "CAPACITE_INVALIDE",
        `Quota invalide pour « ${cle} ».`,
      );
    }
  }
  return definition;
}

/** Charge et valide un jeu de définitions ; refuse une entrée inconnue. */
export function chargerCapacites(
  source: Record<string, DefinitionCapacite>,
): ReadonlyMap<string, DefinitionCapacite> {
  const resultat = new Map<string, DefinitionCapacite>();
  for (const [cle, definition] of Object.entries(source)) {
    resultat.set(cle, validerCapacite(cle, definition));
  }
  return resultat;
}

/** Motif de refus d'une valeur, ou `null` si elle est acceptable. */
export function motifValeurInvalide(
  definition: DefinitionCapacite,
  valeur: unknown,
): string | null {
  switch (definition.type) {
    case "nombre": {
      if (typeof valeur !== "number" || !Number.isFinite(valeur)) {
        return "valeur_non_numerique";
      }
      const { min, max } = definition.bornes ?? {};
      if (min !== undefined && valeur < min) return "hors_bornes";
      if (max !== undefined && valeur > max) return "hors_bornes";
      return null;
    }
    case "booleen":
      return typeof valeur === "boolean" ? null : "valeur_non_booleenne";
    case "choix": {
      if (typeof valeur !== "string") return "valeur_non_textuelle";
      const autorisees = definition.choix ?? [];
      // Une liste vide signifie « pas de contrainte de valeur » (lire_etat).
      if (autorisees.length > 0 && !autorisees.includes(valeur)) {
        return "valeur_hors_choix";
      }
      return null;
    }
    default:
      return "type_inconnu";
  }
}
