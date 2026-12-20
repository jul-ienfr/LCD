/**
 * Façade i18n — missions. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff, type TableLibelles } from "./i18n/catalogues/staff";

type MissionsStaff = NonNullable<CatalogueStaff["missions"]>;

export type TraductionsMissions = Omit<MissionsStaff, "erreurs"> & {
  erreurs: TableLibelles<MissionsStaff["erreurs"]>;
};

export function traductionsMissions(langue: string | null | undefined): TraductionsMissions {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["missions"] as TraductionsMissions, catalogue["missions"]) } as TraductionsMissions;
}
