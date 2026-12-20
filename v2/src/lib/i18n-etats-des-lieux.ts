/**
 * Façade i18n — etats-des-lieux. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsEtatsDesLieux = NonNullable<CatalogueStaff["etats-des-lieux"]>;

export function traductionsEtatsDesLieux(langue: string | null | undefined): TraductionsEtatsDesLieux {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["etats-des-lieux"] as TraductionsEtatsDesLieux, catalogue["etats-des-lieux"]) } as TraductionsEtatsDesLieux;
}
