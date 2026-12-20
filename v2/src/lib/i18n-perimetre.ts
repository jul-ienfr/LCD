/**
 * Façade i18n — perimetre. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsPerimetre = NonNullable<CatalogueStaff["perimetre"]>;

export function traductionsPerimetre(langue: string | null | undefined): TraductionsPerimetre {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["perimetre"] as TraductionsPerimetre, catalogue["perimetre"]) } as TraductionsPerimetre;
}
