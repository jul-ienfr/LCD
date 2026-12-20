/**
 * Façade i18n — messages des routes API internes (staff). Les textes vivent
 * dans `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import {
  catalogueStaff,
  fusionnerSections,
  type CatalogueStaff,
} from "./i18n/catalogues/staff";

export type TraductionsApiInterne = NonNullable<CatalogueStaff["apiInterne"]>;

export function traductionsApiInterne(
  langue: string | null | undefined,
): TraductionsApiInterne {
  const catalogue = catalogueStaff(langue ?? null);
  return {
    ...fusionnerSections(
      catalogueStaff("fr").apiInterne as TraductionsApiInterne,
      catalogue.apiInterne,
    ),
  } as TraductionsApiInterne;
}
