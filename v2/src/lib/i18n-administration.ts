/**
 * Façade i18n — administration. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff, type TableLibelles } from "./i18n/catalogues/staff";

type AdministrationStaff = NonNullable<CatalogueStaff["administration"]>;

export type TraductionsAdministration = Omit<AdministrationStaff, "roles"> & {
  roles: TableLibelles<AdministrationStaff["roles"]>;
};

export function traductionsAdministration(langue: string | null | undefined): TraductionsAdministration {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["administration"] as TraductionsAdministration, catalogue["administration"]) } as TraductionsAdministration;
}
