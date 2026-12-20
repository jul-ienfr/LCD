/**
 * Façade i18n — logements. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsLogements = NonNullable<CatalogueStaff["logements"]>;

export function traductionsLogements(langue: string | null | undefined): TraductionsLogements {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["logements"] as TraductionsLogements, catalogue["logements"]) } as TraductionsLogements;
}
