/**
 * Façade i18n — details. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsDetails = NonNullable<CatalogueStaff["details"]>;

export function traductionsDetails(langue: string | null | undefined): TraductionsDetails {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["details"] as TraductionsDetails, catalogue["details"]) } as TraductionsDetails;
}
