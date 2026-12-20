/**
 * Façade i18n — previsions. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsPrevisions = NonNullable<CatalogueStaff["previsions"]>;

export function traductionsPrevisions(langue: string | null | undefined): TraductionsPrevisions {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["previsions"] as TraductionsPrevisions, catalogue["previsions"]) } as TraductionsPrevisions;
}
