/**
 * Dictionnaire du site public — façade du catalogue invité (spec 010).
 */
import { catalogueInvite, type CatalogueInvite } from "./i18n/catalogues/invite";

export type TraductionsSite = CatalogueInvite["site"];

export function traductionsSite(langue: string): TraductionsSite {
  return catalogueInvite(langue).site;
}
