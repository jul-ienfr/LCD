/**
 * Façade i18n — installation. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsInstallation = NonNullable<CatalogueStaff["installation"]>;

export function traductionsInstallation(langue: string | null | undefined): TraductionsInstallation {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["installation"] as TraductionsInstallation, catalogue["installation"]) } as TraductionsInstallation;
}
