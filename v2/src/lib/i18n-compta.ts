/**
 * Façade i18n — compta. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff, type TableLibelles } from "./i18n/catalogues/staff";

type ComptaStaff = NonNullable<CatalogueStaff["compta"]>;

export type TraductionsCompta = Omit<ComptaStaff, "paramsErreurs"> & {
  paramsErreurs: TableLibelles<ComptaStaff["paramsErreurs"]>;
};

export function traductionsCompta(langue: string | null | undefined): TraductionsCompta {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["compta"] as TraductionsCompta, catalogue["compta"]) } as TraductionsCompta;
}
