/**
 * Façade i18n — demandes-extra. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsDemandesExtra = NonNullable<CatalogueStaff["demandesExtra"]>;

export function traductionsDemandesExtra(langue: string | null | undefined): TraductionsDemandesExtra {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["demandesExtra"] as TraductionsDemandesExtra, catalogue["demandesExtra"]) } as TraductionsDemandesExtra;
}
