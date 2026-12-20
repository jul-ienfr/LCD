import { accesWifi, entetesWifi, qrWifiSvg } from "@/lib/server/wifi-partage";
import type { RequestHandler } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

/**
 * QR code Wi-Fi du logement (format `WIFI:`), scannable par Android et iPhone.
 * Accessible par lien voyageur signé (`?t=`) ou session staff dans le périmètre.
 */
export const GET: RequestHandler = async (event) => {
  const langue = langueRequete(event);
  const tApi = traductionsApiInterne(langue);
  const acces = await accesWifi(event, event.params.id);
  if (acces instanceof Response) return acces;

  const svg = await qrWifiSvg(acces.logement);
  if (!svg) {
    return new Response(tApi.wifiNonRenseigne, {
      status: 404,
      headers: { "cache-control": "private, no-store" },
    });
  }
  return new Response(svg, {
    headers: entetesWifi("image/svg+xml; charset=utf-8"),
  });
};
