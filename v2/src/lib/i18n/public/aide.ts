/**
 * Dictionnaire de l'aide — façade du catalogue invité (spec 010).
 *
 * Les textes vivent dans `src/lib/i18n/catalogues/invite/<locale>.ts`.
 */
import { LOCALES, type CodeLocale } from "@/domain/langue";
import { catalogueInvite, type CatalogueInvite } from "../catalogues/invite";

export type TraductionsAide = CatalogueInvite["aide"];

export const AIDE = Object.fromEntries(
  LOCALES.map((locale) => [locale.code, catalogueInvite(locale.code).aide]),
) as Record<CodeLocale, TraductionsAide>;

/** Traductions de l'aide pour une langue quelconque, repli français. */
export function traductionsAide(langue: unknown): TraductionsAide {
  return catalogueInvite(typeof langue === "string" ? langue : null).aide;
}
