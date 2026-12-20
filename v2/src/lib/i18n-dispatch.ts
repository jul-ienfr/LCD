/**
 * Façade i18n — dispatch. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsDispatch = NonNullable<CatalogueStaff["dispatch"]>;

export function traductionsDispatch(langue: string | null | undefined): TraductionsDispatch {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["dispatch"] as TraductionsDispatch, catalogue["dispatch"]) } as TraductionsDispatch;
}
