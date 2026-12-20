/**
 * Façade i18n — planning-import. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsPlanningImport = NonNullable<CatalogueStaff["planning-import"]>;

export function traductionsPlanningImport(langue: string | null | undefined): TraductionsPlanningImport {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["planning-import"] as TraductionsPlanningImport, catalogue["planning-import"]) } as TraductionsPlanningImport;
}
