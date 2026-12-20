/**
 * Dictionnaire du retour qualitatif — façade du catalogue invité.
 *
 * Le catalogue contient, par locale, les libellés du formulaire, la table des
 * parcours et celle des obstacles.
 */
import type { LanguePublique } from "@/domain/page-publique";
import { catalogueInvite, type CatalogueInvite } from "../catalogues/invite";

export type TraductionsRetour = CatalogueInvite["retour"];

export function libelleParcoursRetour(langue: LanguePublique, id: string): string {
  const parcours = catalogueInvite(langue).retour.parcours as Record<string, string>;
  return parcours[id] ?? (catalogueInvite("fr").retour.parcours as Record<string, string>)[id] ?? id;
}

export function libelleObstacleRetour(langue: LanguePublique, id: string): string {
  const obstacles = catalogueInvite(langue).retour.obstacles as Record<string, string>;
  return obstacles[id] ?? (catalogueInvite("fr").retour.obstacles as Record<string, string>)[id] ?? id;
}

export function traductionsRetour(langue: unknown): TraductionsRetour {
  return catalogueInvite(typeof langue === "string" ? langue : null).retour;
}
