/**
 * Façade i18n - espace propriétaire. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsProprio = NonNullable<CatalogueStaff["proprio"]>;

export function traductionsProprio(langue: string | null | undefined): TraductionsProprio {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["proprio"] as TraductionsProprio, catalogue["proprio"]) } as TraductionsProprio;
}
