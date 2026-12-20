/**
 * Façade i18n — audit. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsAudit = NonNullable<CatalogueStaff["audit"]>;

export function traductionsAudit(langue: string | null | undefined): TraductionsAudit {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["audit"] as TraductionsAudit, catalogue["audit"]) } as TraductionsAudit;
}
