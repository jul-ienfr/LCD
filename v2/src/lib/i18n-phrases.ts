/**
 * Façade i18n — phrases. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsPhrases = NonNullable<CatalogueStaff["phrases"]>;

export function traductionsPhrases(langue: string | null | undefined): TraductionsPhrases {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["phrases"] as TraductionsPhrases, catalogue["phrases"]) } as TraductionsPhrases;
}
