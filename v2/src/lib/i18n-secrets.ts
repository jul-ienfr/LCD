/**
 * Façade i18n - secrets. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsSecrets = NonNullable<CatalogueStaff["secrets"]>;

export function traductionsSecrets(langue: string | null | undefined): TraductionsSecrets {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["secrets"] as TraductionsSecrets, catalogue["secrets"]) } as TraductionsSecrets;
}
