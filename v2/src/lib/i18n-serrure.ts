/**
 * Façade i18n — serrure. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsSerrure = NonNullable<CatalogueStaff["serrure"]>;

export function traductionsSerrure(langue: string | null | undefined): TraductionsSerrure {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["serrure"] as TraductionsSerrure, catalogue["serrure"]) } as TraductionsSerrure;
}
