/**
 * Façade i18n — entretien-domaine. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsEntretienDomaine = NonNullable<CatalogueStaff["entretien-domaine"]>;

export function traductionsEntretienDomaine(langue: string | null | undefined): TraductionsEntretienDomaine {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["entretien-domaine"] as TraductionsEntretienDomaine, catalogue["entretien-domaine"]) } as TraductionsEntretienDomaine;
}
