/**
 * Façade i18n — menage. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsMenage = NonNullable<CatalogueStaff["menage"]>;

export function traductionsMenage(langue: string | null | undefined): TraductionsMenage {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["menage"] as TraductionsMenage, catalogue["menage"]) } as TraductionsMenage;
}
