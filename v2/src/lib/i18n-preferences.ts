/**
 * Façade i18n — preferences. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsPreferences = NonNullable<CatalogueStaff["preferences"]>;

export function traductionsPreferences(langue: string | null | undefined): TraductionsPreferences {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["preferences"] as TraductionsPreferences, catalogue["preferences"]) } as TraductionsPreferences;
}
