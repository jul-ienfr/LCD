/**
 * Façade i18n — portes. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsPortes = NonNullable<CatalogueStaff["portes"]>;

export function traductionsPortes(langue: string | null | undefined): TraductionsPortes {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["portes"] as TraductionsPortes, catalogue["portes"]) } as TraductionsPortes;
}
