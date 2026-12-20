/**
 * Façade i18n — cles-api. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsClesApi = NonNullable<CatalogueStaff["clesApi"]>;

export function traductionsClesApi(langue: string | null | undefined): TraductionsClesApi {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["clesApi"] as TraductionsClesApi, catalogue["clesApi"]) } as TraductionsClesApi;
}
