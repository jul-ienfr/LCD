/**
 * Façade i18n — inventaire. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff, type TableLibelles } from "./i18n/catalogues/staff";

type InventaireStaff = NonNullable<CatalogueStaff["inventaire"]>;

export type TraductionsInventaire = Omit<InventaireStaff, "etats"> & {
  etats: TableLibelles<InventaireStaff["etats"]>;
};

export function traductionsInventaire(langue: string | null | undefined): TraductionsInventaire {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["inventaire"] as TraductionsInventaire, catalogue["inventaire"]) } as TraductionsInventaire;
}
