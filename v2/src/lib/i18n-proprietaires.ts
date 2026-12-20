/**
 * Façade i18n — proprietaires. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsProprietaires = NonNullable<CatalogueStaff["proprietaires"]>;

export function traductionsProprietaires(langue: string | null | undefined): TraductionsProprietaires {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["proprietaires"] as TraductionsProprietaires, catalogue["proprietaires"]) } as TraductionsProprietaires;
}
