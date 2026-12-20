/**
 * Façade i18n — finance. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff, type TableLibelles } from "./i18n/catalogues/staff";

type FinanceStaff = NonNullable<CatalogueStaff["finance"]>;

export type TraductionsFinance = Omit<FinanceStaff, "actionsCaution"> & {
  actionsCaution: TableLibelles<FinanceStaff["actionsCaution"]>;
};

export function traductionsFinance(langue: string | null | undefined): TraductionsFinance {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["finance"] as TraductionsFinance, catalogue["finance"]) } as TraductionsFinance;
}
