import { randomUUID } from "node:crypto";
import { env } from "@/lib/env";
import {
  nomFichierProfilWifi,
  profilWifiMobileconfig,
} from "@/domain/wifi-partage";
import { accesWifi, entetesWifi } from "@/lib/server/wifi-partage";
import type { RequestHandler } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

/**
 * Profil Wi-Fi Apple (`.mobileconfig`) : un téléchargement, puis « Installer »
 * dans Réglages ajoute le réseau. Android n'a pas d'équivalent ouvert ; son
 * chemin est le QR code (`/api/wifi/[id]/qr`).
 */
export const GET: RequestHandler = async (event) => {
  const langue = langueRequete(event);
  const tApi = traductionsApiInterne(langue);
  const acces = await accesWifi(event, event.params.id);
  if (acces instanceof Response) return acces;

  const { logement } = acces;
  if (!logement.wifiSsid?.trim() || !logement.wifiPassword?.trim()) {
    return new Response(tApi.wifiNonRenseigne, {
      status: 404,
      headers: { "cache-control": "private, no-store" },
    });
  }

  const profil = profilWifiMobileconfig({
    ssid: logement.wifiSsid,
    password: logement.wifiPassword,
    identifiant: `fr.lcd.wifi.${logement.id}`,
    uuid: randomUUID().toUpperCase(),
    nomAffiche: logement.nom,
    organisation: env.APP_URL,
  });

  return new Response(profil, {
    headers: {
      ...entetesWifi("application/x-apple-aspen-config; charset=utf-8"),
      "content-disposition": `attachment; filename="${nomFichierProfilWifi(logement.code)}"`,
    },
  });
};
