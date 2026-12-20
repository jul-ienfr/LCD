/**
 * Façade i18n — demandes. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsDemandes = NonNullable<CatalogueStaff["demandes"]>;

export function traductionsDemandes(langue: string | null | undefined): TraductionsDemandes {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["demandes"] as TraductionsDemandes, catalogue["demandes"]) } as TraductionsDemandes;
}
