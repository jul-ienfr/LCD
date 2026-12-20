/**
 * Façade i18n — reglages-groupe. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsReglagesGroupe = NonNullable<CatalogueStaff["reglages-groupe"]>;

export function traductionsReglagesGroupe(langue: string | null | undefined): TraductionsReglagesGroupe {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["reglages-groupe"] as TraductionsReglagesGroupe, catalogue["reglages-groupe"]) } as TraductionsReglagesGroupe;
}
