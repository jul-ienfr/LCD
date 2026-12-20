/**
 * Façade i18n - systeme. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsSysteme = NonNullable<CatalogueStaff["systeme"]>;

export function traductionsSysteme(langue: string | null | undefined): TraductionsSysteme {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["systeme"] as TraductionsSysteme, catalogue["systeme"]) } as TraductionsSysteme;
}
