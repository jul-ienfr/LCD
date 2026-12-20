/**
 * Dictionnaire du tunnel de réservation — façade du catalogue invité.
 *
 * Les messages dynamiques sont des messages ICU : `{occupants}`,
 * `{montant}`, `{incluses}`. Les appeler avec `tf()` (lib/i18n/message).
 */
import { LOCALES, type CodeLocale } from "@/domain/langue";
import { catalogueInvite, type CatalogueInvite } from "../catalogues/invite";

export type TraductionsReservation = CatalogueInvite["reservation"];

export const RESERVATION = Object.fromEntries(
  LOCALES.map((locale) => [locale.code, catalogueInvite(locale.code).reservation]),
) as Record<CodeLocale, TraductionsReservation>;

export function traductionsReservation(langue: unknown): TraductionsReservation {
  return catalogueInvite(typeof langue === "string" ? langue : null).reservation;
}
