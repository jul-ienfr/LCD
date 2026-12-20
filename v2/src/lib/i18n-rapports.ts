/**
 * Façade i18n — rapports. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsRapports = NonNullable<CatalogueStaff["rapports"]>;

export function traductionsRapports(langue: string | null | undefined): TraductionsRapports {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["rapports"] as TraductionsRapports, catalogue["rapports"]) } as TraductionsRapports;
}
