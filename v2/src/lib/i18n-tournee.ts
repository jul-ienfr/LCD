/**
 * Façade i18n — tournee. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsTournee = NonNullable<CatalogueStaff["tournee"]>;

export function traductionsTournee(langue: string | null | undefined): TraductionsTournee {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["tournee"] as TraductionsTournee, catalogue["tournee"]) } as TraductionsTournee;
}
