/**
 * Façade i18n — acces. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsAcces = NonNullable<CatalogueStaff["acces"]>;

export function traductionsAcces(langue: string | null | undefined): TraductionsAcces {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["acces"] as TraductionsAcces, catalogue["acces"]) } as TraductionsAcces;
}
