/**
 * Façade i18n — dashboard. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsDashboard = NonNullable<CatalogueStaff["dashboard"]>;

export function traductionsDashboard(langue: string | null | undefined): TraductionsDashboard {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["dashboard"] as TraductionsDashboard, catalogue["dashboard"]) } as TraductionsDashboard;
}

/** Alias historique. */
export const traductionsTableauBord = traductionsDashboard;
