/**
 * Façade i18n — zones. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsZones = NonNullable<CatalogueStaff["zones"]>;

export function traductionsZones(langue: string | null | undefined): TraductionsZones {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["zones"] as TraductionsZones, catalogue["zones"]) } as TraductionsZones;
}
