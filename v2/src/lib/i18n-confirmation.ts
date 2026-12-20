/**
 * Façade i18n — confirmation. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsConfirmation = NonNullable<CatalogueStaff["confirmation"]>;

export function traductionsConfirmation(langue: string | null | undefined): TraductionsConfirmation {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["confirmation"] as TraductionsConfirmation, catalogue["confirmation"]) } as TraductionsConfirmation;
}
