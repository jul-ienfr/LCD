/**
 * Façade i18n - relevés archivés. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsProprioReleves = NonNullable<CatalogueStaff["proprioReleves"]>;

export function traductionsProprioReleves(langue: string | null | undefined): TraductionsProprioReleves {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["proprioReleves"] as TraductionsProprioReleves, catalogue["proprioReleves"]) } as TraductionsProprioReleves;
}
