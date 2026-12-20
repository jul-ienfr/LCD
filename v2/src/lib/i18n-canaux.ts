/**
 * Façade i18n — canaux. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsCanaux = NonNullable<CatalogueStaff["canaux"]>;

export function traductionsCanaux(langue: string | null | undefined): TraductionsCanaux {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["canaux"] as TraductionsCanaux, catalogue["canaux"]) } as TraductionsCanaux;
}
