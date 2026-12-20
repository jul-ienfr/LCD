/**
 * Façade i18n — conformite-logements. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsConformiteLogements = NonNullable<CatalogueStaff["conformiteLogements"]>;

export function traductionsConformiteLogements(langue: string | null | undefined): TraductionsConformiteLogements {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["conformiteLogements"] as TraductionsConformiteLogements, catalogue["conformiteLogements"]) } as TraductionsConformiteLogements;
}
