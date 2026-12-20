/**
 * Façade i18n — intervenants. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsIntervenants = NonNullable<CatalogueStaff["intervenants"]>;

export function traductionsIntervenants(langue: string | null | undefined): TraductionsIntervenants {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["intervenants"] as TraductionsIntervenants, catalogue["intervenants"]) } as TraductionsIntervenants;
}
