/**
 * Façade i18n — import-annonce. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsImportAnnonce = NonNullable<CatalogueStaff["importAnnonce"]>;

export function traductionsImportAnnonce(langue: string | null | undefined): TraductionsImportAnnonce {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["importAnnonce"] as TraductionsImportAnnonce, catalogue["importAnnonce"]) } as TraductionsImportAnnonce;
}
