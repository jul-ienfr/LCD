/**
 * Façade i18n — widget de réservation embarqué (iframe publique).
 */
import { catalogueInvite, type CatalogueInvite } from "./i18n/catalogues/invite";

export type TraductionsWidget = NonNullable<CatalogueInvite["widget"]>;

export function traductionsWidget(langue: string | null | undefined): TraductionsWidget {
  return catalogueInvite(langue).widget;
}
