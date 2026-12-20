import type { RequestEvent } from "@sveltejs/kit";
import QRCode from "qrcode";
import { peutVoirLogement } from "@/domain/perimetre";
import { verifierLienGuide } from "@/domain/guide-voyageur";
import type { Logement } from "@/domain/logement";
import { chaineWifiInvitation } from "@/domain/wifi-partage";
import { env } from "@/lib/env";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { verifierTokenVoyageur } from "@/lib/voyageur-token";
import { langueRequete } from "@/lib/server/langue";
import { traductionsCanaux } from "@/lib/i18n-canaux";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

/**
 * Accès aux ressources Wi-Fi d'un logement.
 *
 * Deux porteurs légitimes :
 *  - un lien voyageur signé (`t`), jeton de séjour ou lien guide — les deux
 *    portent `tenantId`, `logementId`, `reservationId` et une expiration ;
 *  - une session staff, bornée par le périmètre de logements.
 *
 * Toute autre demande reçoit 401 ou 404 sans révéler si le logement existe.
 */
export interface AccesWifi {
  tenantId: string;
  logement: Logement;
}

function refus(message: string, statut: number): Response {
  return new Response(message, {
    status: statut,
    headers: { "cache-control": "private, no-store" },
  });
}

async function logementDuTenant(
  tenantId: string,
  logementId: string,
): Promise<Logement | null> {
  return new DrizzleLogementRepository().trouverParId(tenantId, logementId);
}

export async function accesWifi(
  event: RequestEvent,
  logementId: string,
): Promise<AccesWifi | Response> {
  const langue = langueRequete(event);
  const t = traductionsCanaux(langue);
  const tApi = traductionsApiInterne(langue);
  const token = event.url.searchParams.get("t")?.trim() ?? "";
  if (token) {
    const voyageur = verifierTokenVoyageur(token);
    const guide = voyageur
      ? null
      : verifierLienGuide(env.BETTER_AUTH_SECRET, token);
    const payload = voyageur ?? guide;
    if (!payload || payload.logementId !== logementId) {
      return refus(tApi.lienInvalideExpire, 404);
    }
    const logement = await logementDuTenant(payload.tenantId, logementId);
    return logement
      ? { tenantId: payload.tenantId, logement }
      : refus(t.msgLogementIntrouvable, 404);
  }

  const session = event.locals.session;
  if (!session || session.user.actif === false || !session.user.tenantId) {
    return refus(tApi.nonAutorise, 401);
  }
  const perimetre = await perimetreDeSession(session, session.user.tenantId);
  if (!peutVoirLogement(perimetre, logementId)) {
    return refus(t.msgLogementIntrouvable, 404);
  }
  const logement = await logementDuTenant(session.user.tenantId, logementId);
  return logement
    ? { tenantId: session.user.tenantId, logement }
    : refus(t.msgLogementIntrouvable, 404);
}

/** QR code SVG de la chaîne Wi-Fi ; `null` si le logement n'a pas de Wi-Fi. */
export async function qrWifiSvg(logement: Logement): Promise<string | null> {
  if (!logement.wifiSsid?.trim() || !logement.wifiPassword?.trim()) {
    return null;
  }
  return QRCode.toString(
    chaineWifiInvitation({
      ssid: logement.wifiSsid,
      password: logement.wifiPassword,
    }),
    { type: "svg", margin: 1, width: 320, errorCorrectionLevel: "M" },
  );
}

/** En-têtes communs aux réponses Wi-Fi : jamais mises en cache. */
export function entetesWifi(contentType: string): Record<string, string> {
  return {
    "content-type": contentType,
    "cache-control": "private, no-store",
    "x-robots-tag": "noindex, nofollow",
  };
}
