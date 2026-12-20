/**
 * Façade i18n — suivi. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsSuivi = NonNullable<CatalogueStaff["suivi"]>;

export function traductionsSuivi(langue: string | null | undefined): TraductionsSuivi {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["suivi"] as TraductionsSuivi, catalogue["suivi"]) } as TraductionsSuivi;
}
