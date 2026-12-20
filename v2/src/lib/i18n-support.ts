/**
 * Façade i18n - support. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsSupport = NonNullable<CatalogueStaff["support"]>;

export function traductionsSupport(langue: string | null | undefined): TraductionsSupport {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["support"] as TraductionsSupport, catalogue["support"]) } as TraductionsSupport;
}
