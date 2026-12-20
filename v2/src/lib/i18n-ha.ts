/**
 * Façade i18n — ha. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";
import { formaterMessage } from "./i18n/message";

export type TraductionsHa = NonNullable<CatalogueStaff["ha"]>;

export function traductionsHa(langue: string | null | undefined): TraductionsHa {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["ha"] as TraductionsHa, catalogue["ha"]) } as TraductionsHa;
}

/** Formate un âge en secondes selon les libellés de la locale. */
export function formaterAge(d: TraductionsHa, ageS: number): string {
  if (ageS < 60) return formaterMessage(d.ageSecondes, { n: ageS });
  if (ageS < 3600) return formaterMessage(d.ageMinutes, { n: Math.floor(ageS / 60) });
  return formaterMessage(d.ageHeures, { n: Math.floor(ageS / 3600) });
}
