/**
 * Façade i18n — statuts. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff, type TableLibelles } from "./i18n/catalogues/staff";

export type TraductionsStatuts = TableLibelles<NonNullable<CatalogueStaff["statuts"]>>;

export function traductionsStatuts(langue: string | null | undefined): TraductionsStatuts {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["statuts"] as TraductionsStatuts, catalogue["statuts"]) } as TraductionsStatuts;
}
