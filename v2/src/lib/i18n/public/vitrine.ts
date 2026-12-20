/**
 * Dictionnaire de la vitrine — façade du catalogue invité.
 */
import { LOCALES, type CodeLocale } from "@/domain/langue";
import { catalogueInvite, type CatalogueInvite } from "../catalogues/invite";

export type TraductionsVitrine = CatalogueInvite["vitrine"];

export const VITRINE = Object.fromEntries(
  LOCALES.map((locale) => [locale.code, catalogueInvite(locale.code).vitrine]),
) as Record<CodeLocale, TraductionsVitrine>;

export function traductionsVitrine(langue: unknown): TraductionsVitrine {
  return catalogueInvite(typeof langue === "string" ? langue : null).vitrine;
}
