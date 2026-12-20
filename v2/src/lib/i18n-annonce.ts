/**
 * Façade i18n — annonce. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsAnnonce = NonNullable<CatalogueStaff["annonce"]>;

export function traductionsAnnonce(langue: string | null | undefined): TraductionsAnnonce {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["annonce"] as TraductionsAnnonce, catalogue["annonce"]) } as TraductionsAnnonce;
}
