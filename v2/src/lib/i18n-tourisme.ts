/**
 * Façade i18n — tourisme. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsTourisme = NonNullable<CatalogueStaff["tourisme"]>;

export function traductionsTourisme(langue: string | null | undefined): TraductionsTourisme {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["tourisme"] as TraductionsTourisme, catalogue["tourisme"]) } as TraductionsTourisme;
}
