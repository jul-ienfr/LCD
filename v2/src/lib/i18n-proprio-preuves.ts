/**
 * Façade i18n - preuves des interventions. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsProprioPreuves = NonNullable<CatalogueStaff["proprioPreuves"]>;

export function traductionsProprioPreuves(langue: string | null | undefined): TraductionsProprioPreuves {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["proprioPreuves"] as TraductionsProprioPreuves, catalogue["proprioPreuves"]) } as TraductionsProprioPreuves;
}
