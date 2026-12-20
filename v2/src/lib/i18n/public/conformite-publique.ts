/**
 * Dictionnaire de la page conformité publique - façade du catalogue invité
 * (spec 010). Les textes vivent dans
 * `src/lib/i18n/catalogues/invite/<locale>.ts`.
 */
import { catalogueInvite, type CatalogueInvite } from "../catalogues/invite";

export type TraductionsConformitePublique = CatalogueInvite["conformitePublique"];

export function traductionsConformitePublique(
  langue: string | null | undefined,
): TraductionsConformitePublique {
  return catalogueInvite(langue).conformitePublique;
}
