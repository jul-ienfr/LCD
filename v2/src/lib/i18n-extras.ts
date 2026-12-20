/**
 * Façade i18n — extras. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsExtras = NonNullable<CatalogueStaff["extras"]>;

export function traductionsExtras(langue: string | null | undefined): TraductionsExtras {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["extras"] as TraductionsExtras, catalogue["extras"]) } as TraductionsExtras;
}
