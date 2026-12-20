/**
 * Façade i18n — communication. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsCommunication = NonNullable<CatalogueStaff["communication"]>;

export function traductionsCommunication(langue: string | null | undefined): TraductionsCommunication {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["communication"] as TraductionsCommunication, catalogue["communication"]) } as TraductionsCommunication;
}
