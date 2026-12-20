/**
 * Façade i18n — depenses. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsDepenses = NonNullable<CatalogueStaff["depenses"]>;

export function traductionsDepenses(langue: string | null | undefined): TraductionsDepenses {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["depenses"] as TraductionsDepenses, catalogue["depenses"]) } as TraductionsDepenses;
}
