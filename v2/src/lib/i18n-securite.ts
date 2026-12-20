/**
 * Façade i18n — securite. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsSecurite = NonNullable<CatalogueStaff["securite"]>;

export function traductionsSecurite(langue: string | null | undefined): TraductionsSecurite {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["securite"] as TraductionsSecurite, catalogue["securite"]) } as TraductionsSecurite;
}
