/**
 * Façade i18n — guide-editeur. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsGuideEditeur = NonNullable<CatalogueStaff["guideEditeur"]>;

export function traductionsGuideEditeur(langue: string | null | undefined): TraductionsGuideEditeur {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["guideEditeur"] as TraductionsGuideEditeur, catalogue["guideEditeur"]) } as TraductionsGuideEditeur;
}
