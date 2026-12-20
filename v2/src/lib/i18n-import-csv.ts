/**
 * Façade i18n — import-csv. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsImportCsv = NonNullable<CatalogueStaff["importCsv"]>;

export function traductionsImportCsv(langue: string | null | undefined): TraductionsImportCsv {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["importCsv"] as TraductionsImportCsv, catalogue["importCsv"]) } as TraductionsImportCsv;
}
