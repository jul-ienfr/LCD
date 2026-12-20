/**
 * Façade i18n — integrations. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsIntegrations = NonNullable<CatalogueStaff["integrations"]>;

export function traductionsIntegrations(langue: string | null | undefined): TraductionsIntegrations {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["integrations"] as TraductionsIntegrations, catalogue["integrations"]) } as TraductionsIntegrations;
}
