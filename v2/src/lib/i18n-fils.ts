/**
 * Façade i18n — fils. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsFils = NonNullable<CatalogueStaff["fils"]>;

export function traductionsFils(langue: string | null | undefined): TraductionsFils {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["fils"] as TraductionsFils, catalogue["fils"]) } as TraductionsFils;
}

/** Messages de confirmation indexés par le paramètre `?ok=` de l'URL. */
export function messageFils(t: TraductionsFils, cle: string): string {
  const table = t as unknown as Record<string, string>;
  return table[cle] ?? t.erreur;
}
