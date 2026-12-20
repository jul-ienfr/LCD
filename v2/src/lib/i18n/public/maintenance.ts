/**
 * Dictionnaire de la page de maintenance — façade du catalogue invité.
 */
import { LOCALES, type CodeLocale } from "@/domain/langue";
import { catalogueInvite, type CatalogueInvite } from "../catalogues/invite";

export type TraductionsMaintenance = CatalogueInvite["maintenance"];

export const MAINTENANCE = Object.fromEntries(
  LOCALES.map((locale) => [locale.code, catalogueInvite(locale.code).maintenance]),
) as Record<CodeLocale, TraductionsMaintenance>;

export function traductionsMaintenance(langue: unknown): TraductionsMaintenance {
  return catalogueInvite(typeof langue === "string" ? langue : null).maintenance;
}
