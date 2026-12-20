/**
 * Façade i18n — planning. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsPlanning = NonNullable<CatalogueStaff["planning"]>;

export function traductionsPlanning(langue: string | null | undefined): TraductionsPlanning {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["planning"] as TraductionsPlanning, catalogue["planning"]) } as TraductionsPlanning;
}
