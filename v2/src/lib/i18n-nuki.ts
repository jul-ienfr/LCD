/**
 * Façade i18n — nuki. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsNuki = NonNullable<CatalogueStaff["nuki"]>;

export function traductionsNuki(langue: string | null | undefined): TraductionsNuki {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["nuki"] as TraductionsNuki, catalogue["nuki"]) } as TraductionsNuki;
}
