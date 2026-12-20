/**
 * Façade i18n — voyageurs. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsVoyageurs = NonNullable<CatalogueStaff["voyageurs"]>;

export function traductionsVoyageurs(langue: string | null | undefined): TraductionsVoyageurs {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["voyageurs"] as TraductionsVoyageurs, catalogue["voyageurs"]) } as TraductionsVoyageurs;
}
