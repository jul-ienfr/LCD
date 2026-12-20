/**
 * Façade i18n — recherche. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsRecherche = NonNullable<CatalogueStaff["recherche"]>;

export function traductionsRecherche(langue: string | null | undefined): TraductionsRecherche {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["recherche"] as TraductionsRecherche, catalogue["recherche"]) } as TraductionsRecherche;
}
