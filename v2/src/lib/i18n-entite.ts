/**
 * Façade i18n — entite. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsEntite = NonNullable<CatalogueStaff["entite"]>;

export function traductionsEntite(langue: string | null | undefined): TraductionsEntite {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["entite"] as TraductionsEntite, catalogue["entite"]) } as TraductionsEntite;
}
