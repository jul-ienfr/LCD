/**
 * Façade i18n — tranquillite. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsTranquillite = NonNullable<CatalogueStaff["tranquillite"]>;

export function traductionsTranquillite(langue: string | null | undefined): TraductionsTranquillite {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["tranquillite"] as TraductionsTranquillite, catalogue["tranquillite"]) } as TraductionsTranquillite;
}
