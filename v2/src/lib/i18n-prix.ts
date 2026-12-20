/**
 * Façade i18n — prix. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsPrix = NonNullable<CatalogueStaff["prix"]>;

export function traductionsPrix(langue: string | null | undefined): TraductionsPrix {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["prix"] as TraductionsPrix, catalogue["prix"]) } as TraductionsPrix;
}
