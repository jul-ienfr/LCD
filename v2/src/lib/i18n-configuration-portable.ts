/**
 * Façade i18n — configuration-portable. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsConfigurationPortable = NonNullable<CatalogueStaff["configuration-portable"]>;

export function traductionsConfigurationPortable(langue: string | null | undefined): TraductionsConfigurationPortable {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["configuration-portable"] as TraductionsConfigurationPortable, catalogue["configuration-portable"]) } as TraductionsConfigurationPortable;
}
