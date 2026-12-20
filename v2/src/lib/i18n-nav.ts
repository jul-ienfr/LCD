/**
 * Façade i18n — navigation. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff, type TableLibelles } from "./i18n/catalogues/staff";

type NavigationStaff = NonNullable<CatalogueStaff["navigation"]>;

export type TraductionsNavigation = Omit<NavigationStaff, "roles"> & {
  roles: TableLibelles<NavigationStaff["roles"]>;
};

export function traductionsNavigation(langue: string | null | undefined): TraductionsNavigation {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["navigation"] as TraductionsNavigation, catalogue["navigation"]) } as TraductionsNavigation;
}
