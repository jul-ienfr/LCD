/**
 * Façade i18n — relation. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsRelation = NonNullable<CatalogueStaff["relation"]>;

export function traductionsRelation(langue: string | null | undefined): TraductionsRelation {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["relation"] as TraductionsRelation, catalogue["relation"]) } as TraductionsRelation;
}
