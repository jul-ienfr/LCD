/**
 * Façade i18n — reservation-test. Les textes vivent dans
 * `src/lib/i18n/catalogues/staff/<locale>.ts` (spec 010).
 */
import { catalogueStaff, fusionnerSections, type CatalogueStaff } from "./i18n/catalogues/staff";

export type TraductionsReservationTest = NonNullable<CatalogueStaff["reservationTest"]>;

export function traductionsReservationTest(langue: string | null | undefined): TraductionsReservationTest {
  const catalogue = catalogueStaff(langue ?? null);
  return { ...fusionnerSections(catalogueStaff("fr")["reservationTest"] as TraductionsReservationTest, catalogue["reservationTest"]) } as TraductionsReservationTest;
}
