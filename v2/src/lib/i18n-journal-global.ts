/**
 * Façade i18n - journal global. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsJournalGlobal = NonNullable<CatalogueStaff["journalGlobal"]>;

export function traductionsJournalGlobal(langue: string | null | undefined): TraductionsJournalGlobal {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["journalGlobal"] as TraductionsJournalGlobal, catalogue["journalGlobal"]) } as TraductionsJournalGlobal;
}
