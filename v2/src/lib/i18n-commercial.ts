/**
 * Façade i18n - commercial. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsCommercial = NonNullable<CatalogueStaff["commercial"]>;

export function traductionsCommercial(langue: string | null | undefined): TraductionsCommercial {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["commercial"] as TraductionsCommercial, catalogue["commercial"]) } as TraductionsCommercial;
}
