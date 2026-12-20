/**
 * Façade i18n — stocks. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsStocks = NonNullable<CatalogueStaff["stocks"]>;

export function traductionsStocks(langue: string | null | undefined): TraductionsStocks {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["stocks"] as TraductionsStocks, catalogue["stocks"]) } as TraductionsStocks;
}
