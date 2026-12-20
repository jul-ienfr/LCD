/**
 * Façade i18n — conformite. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsConformite = NonNullable<CatalogueStaff["conformite"]>;

export function traductionsConformite(langue: string | null | undefined): TraductionsConformite {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["conformite"] as TraductionsConformite, catalogue["conformite"]) } as TraductionsConformite;
}
