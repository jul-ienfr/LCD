import { ErreurMetier } from "./erreurs";

/**
 * Périmètre de logements d'un compte staff.
 *
 * Deux idées, et rien de plus :
 *
 *   - un compte est soit « tenant » (tous les logements de l'espace), soit
 *     « restreinte » (seulement ceux qu'on lui a nommés, directement ou par
 *     ses groupes). Le défaut historique est `tenant` : aucun compte existant
 *     ne change de comportement tant qu'un administrateur n'a pas restreint.
 *   - une autorisation porte un niveau : `lecture` (consulter) ou `gestion`
 *     (modifier). Le niveau le plus fort gagne quand plusieurs sources se
 *     recouvrent — un groupe ne peut pas retirer ce qu'une attribution directe
 *     accorde.
 *
 * Le domaine ne connaît ni Drizzle ni la session : il reçoit des faits
 * (portée, attributions) et rend une décision. Les routes ne recalculent
 * jamais le périmètre elles-mêmes.
 */

export const PORTEES_LOGEMENTS = ["tenant", "restreinte"] as const;
export type PorteeLogements = (typeof PORTEES_LOGEMENTS)[number];

export const NIVEAUX_ACCES_LOGEMENT = ["lecture", "gestion"] as const;
export type NiveauAccesLogement = (typeof NIVEAUX_ACCES_LOGEMENT)[number];

export const SOURCES_ATTRIBUTION = ["utilisateur", "groupe"] as const;
export type SourceAttribution = (typeof SOURCES_ATTRIBUTION)[number];

export interface AttributionLogement {
  logementId: string;
  niveau: NiveauAccesLogement;
  source: SourceAttribution;
  /** Renseigné pour une attribution de groupe : d'où vient le droit. */
  groupeId?: string | null;
  groupeNom?: string | null;
}

export interface PerimetreLogements {
  portee: PorteeLogements;
  /** Vrai pour `tenant` : aucune liste de logements à appliquer. */
  toutLeTenant: boolean;
  /** Toutes les attributions connues, pour l'écran d'administration. */
  attributions: readonly AttributionLogement[];
  /** Niveau effectif par logement, après fusion des sources. */
  niveaux: ReadonlyMap<string, NiveauAccesLogement>;
}

export function porteeLogementsValide(
  valeur: string,
): valeur is PorteeLogements {
  return (PORTEES_LOGEMENTS as readonly string[]).includes(valeur);
}

export function niveauAccesValide(
  valeur: string,
): valeur is NiveauAccesLogement {
  return (NIVEAUX_ACCES_LOGEMENT as readonly string[]).includes(valeur);
}

/** `gestion` couvre `lecture` ; le rang sert à fusionner sans ordre implicite. */
export function rangNiveau(niveau: NiveauAccesLogement): number {
  return niveau === "gestion" ? 2 : 1;
}

export function perimetreTenant(): PerimetreLogements {
  return {
    portee: "tenant",
    toutLeTenant: true,
    attributions: [],
    niveaux: new Map(),
  };
}

/**
 * Fusionne les attributions en gardant le niveau le plus fort par logement.
 * Une attribution de niveau inconnu est ignorée plutôt que promue : une
 * donnée corrompue ne doit pas élargir un droit.
 */
export function construirePerimetre(
  portee: PorteeLogements,
  attributions: readonly AttributionLogement[],
): PerimetreLogements {
  const niveaux = new Map<string, NiveauAccesLogement>();
  for (const attribution of attributions) {
    if (!niveauAccesValide(attribution.niveau)) continue;
    if (!attribution.logementId) continue;
    const precedent = niveaux.get(attribution.logementId);
    if (!precedent || rangNiveau(attribution.niveau) > rangNiveau(precedent)) {
      niveaux.set(attribution.logementId, attribution.niveau);
    }
  }
  return {
    portee,
    toutLeTenant: portee === "tenant",
    attributions: [...attributions],
    niveaux,
  };
}

export function perimetreRestreint(
  attributions: readonly AttributionLogement[],
): PerimetreLogements {
  return construirePerimetre("restreinte", attributions);
}

/** Niveau effectif, `null` si le logement est hors périmètre. */
export function niveauEffectif(
  perimetre: PerimetreLogements,
  logementId: string,
): NiveauAccesLogement | null {
  if (perimetre.toutLeTenant) return "gestion";
  return perimetre.niveaux.get(logementId) ?? null;
}

export function peutVoirLogement(
  perimetre: PerimetreLogements,
  logementId: string,
): boolean {
  return niveauEffectif(perimetre, logementId) !== null;
}

export function peutGererLogement(
  perimetre: PerimetreLogements,
  logementId: string,
): boolean {
  return niveauEffectif(perimetre, logementId) === "gestion";
}

/** Identifiants visibles, ou `null` quand tout le tenant est ouvert. */
export function logementsVisibles(
  perimetre: PerimetreLogements,
): string[] | null {
  if (perimetre.toutLeTenant) return null;
  return [...perimetre.niveaux.keys()];
}

/** Filtre une liste déjà chargée ; ne touche jamais à la requête SQL. */
export function filtrerParPerimetre<T extends { id: string }>(
  perimetre: PerimetreLogements,
  elements: readonly T[],
): T[] {
  if (perimetre.toutLeTenant) return [...elements];
  return elements.filter((element) => perimetre.niveaux.has(element.id));
}

/** Les réservations, missions, etc. ne portent qu'un `logementId`. */
export function filtrerParLogement<T extends { logementId: string }>(
  perimetre: PerimetreLogements,
  elements: readonly T[],
): T[] {
  if (perimetre.toutLeTenant) return [...elements];
  return elements.filter((element) => perimetre.niveaux.has(element.logementId));
}

export function exigerGestionLogement(
  perimetre: PerimetreLogements,
  logementId: string,
): void {
  if (peutGererLogement(perimetre, logementId)) return;
  throw new ErreurMetier(
    "LOGEMENT_HORS_PERIMETRE",
    "Ce logement ne fait pas partie de votre périmètre de gestion.",
  );
}

export function exigerLectureLogement(
  perimetre: PerimetreLogements,
  logementId: string,
): void {
  if (peutVoirLogement(perimetre, logementId)) return;
  throw new ErreurMetier(
    "LOGEMENT_HORS_PERIMETRE",
    "Ce logement ne fait pas partie de votre périmètre.",
  );
}

/**
 * Un compte restreint ne crée pas de logement : il ne le verrait pas ensuite,
 * et la création est un acte d'administration du parc.
 */
export function exigerPorteeTenant(
  perimetre: PerimetreLogements,
  message = "La création d’un logement est réservée aux comptes qui gèrent tout le parc.",
): void {
  if (perimetre.toutLeTenant) return;
  throw new ErreurMetier("LOGEMENT_HORS_PERIMETRE", message);
}

/** Description courte pour l'écran d'administration et les journaux. */
export function resumerPerimetre(perimetre: PerimetreLogements): string {
  if (perimetre.toutLeTenant) return "Tout le parc";
  const total = perimetre.niveaux.size;
  return `${total} logement${total > 1 ? "s" : ""} autorisé${total > 1 ? "s" : ""}`;
}
