/**
 * Façade i18n — verifications-identite. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsVerificationsIdentite = NonNullable<CatalogueStaff["verifications-identite"]>;

export function traductionsVerificationsIdentite(langue: string | null | undefined): TraductionsVerificationsIdentite {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["verifications-identite"] as TraductionsVerificationsIdentite, catalogue["verifications-identite"]) } as TraductionsVerificationsIdentite;
}
