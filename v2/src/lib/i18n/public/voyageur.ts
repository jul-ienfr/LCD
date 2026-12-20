/**
 * Dictionnaire du premier écran voyageur — façade du catalogue invité.
 */
import { LOCALES, type CodeLocale } from "@/domain/langue";
import { catalogueInvite, type CatalogueInvite } from "../catalogues/invite";

export type { Langue } from "@/lib/i18n";
export type { LanguePublique } from "@/domain/page-publique";

export type TraductionsVoyageur = CatalogueInvite["voyageurPublic"];

export const VOYAGEUR = Object.fromEntries(
  LOCALES.map((locale) => [locale.code, catalogueInvite(locale.code).voyageurPublic]),
) as Record<CodeLocale, TraductionsVoyageur>;

export function traductionsVoyageur(langue?: string | null): TraductionsVoyageur {
  return catalogueInvite(langue ?? null).voyageurPublic;
}
