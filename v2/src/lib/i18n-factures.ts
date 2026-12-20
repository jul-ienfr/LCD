/**
 * Façade i18n — factures. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsFactures = NonNullable<CatalogueStaff["factures"]>;

export function traductionsFactures(langue: string | null | undefined): TraductionsFactures {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["factures"] as TraductionsFactures, catalogue["factures"]) } as TraductionsFactures;
}
