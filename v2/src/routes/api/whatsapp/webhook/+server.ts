import { createHmac, timingSafeEqual } from "node:crypto";
import { json } from "@sveltejs/kit";
import { RecevoirMessageCanal } from "@/application/use-cases/recevoir-message-canal";
import { DrizzleFilsVoyageurRepository } from "@/infrastructure/db/repositories/fils-voyageur-repository";
import { DrizzleMessagesCanalRepository } from "@/infrastructure/db/repositories/messages-canal-repository";
import { DrizzleWhatsappConfigRepository } from "@/infrastructure/db/repositories/whatsapp-config-repository";
import { lireNotificationsWhatsApp } from "@/domain/message-canal";
import { env } from "@/lib/env";
import { logErreur } from "@/lib/logger";
import type { RequestHandler } from "./$types";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

/**
 * Webhook WhatsApp Cloud (spec 009, US5 / T111-T113).
 *
 * GET : vérification d'abonnement Meta (jeton comparé à WHATSAPP_VERIFY_TOKEN).
 * POST : signature `x-hub-signature-256` vérifiée sur le corps brut avant tout
 * parsage. Le tenant vient du `phone_number_id` via une fonction SQL bornée ;
 * un numéro inconnu ou inactif est ignoré. Chaque événement est idempotent
 * (external_id), donc une redélivrance Meta ne crée pas de doublon.
 */

function signatureValide(
  corps: string,
  entete: string,
  secret: string,
): boolean {
  if (!entete.startsWith("sha256=")) return false;
  const attendue = createHmac("sha256", secret)
    .update(corps, "utf8")
    .digest("hex");
  const recue = entete.slice("sha256=".length).trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(recue)) return false;
  const a = Buffer.from(attendue, "hex");
  const b = Buffer.from(recue, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export const GET: RequestHandler = ({ url, request, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  const mode = url.searchParams.get("hub.mode");
  const jeton = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge") ?? "";
  if (!env.WHATSAPP_VERIFY_TOKEN) {
    return json(
      { ok: false, erreur: tApi.whatsappNonConfigure },
      { status: 503 },
    );
  }
  if (mode === "subscribe" && jeton === env.WHATSAPP_VERIFY_TOKEN) {
    return new Response(challenge, {
      headers: { "content-type": "text/plain; charset=utf-8" },
    });
  }
  return json({ ok: false, erreur: tApi.verificationRefusee }, { status: 403 });
};

export const POST: RequestHandler = async ({ request, url, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  if (!env.WHATSAPP_APP_SECRET) {
    return json(
      { ok: false, erreur: tApi.whatsappNonConfigure },
      { status: 503 },
    );
  }
  // Une notification Meta reste petite ; borner le corps évite de charger en
  // mémoire un envoi anonyme démesuré avant même la vérification.
  const annonce = Number(request.headers.get("content-length") ?? "0");
  if (Number.isFinite(annonce) && annonce > 1_000_000) {
    return json({ ok: false, erreur: tApi.corpsTropVolumineux }, { status: 413 });
  }
  const corps = await request.text();
  if (corps.length > 1_000_000) {
    return json({ ok: false, erreur: tApi.corpsTropVolumineux }, { status: 413 });
  }
  const entete = request.headers.get("x-hub-signature-256") ?? "";
  if (!signatureValide(corps, entete, env.WHATSAPP_APP_SECRET)) {
    return json({ ok: false, erreur: tApi.signatureInvalide }, { status: 401 });
  }

  let payload: unknown;
  try {
    payload = JSON.parse(corps);
  } catch {
    return json({ ok: false, erreur: tApi.corpsJsonInvalide }, { status: 400 });
  }

  const evenements = lireNotificationsWhatsApp(payload);
  if (evenements.length === 0) {
    return json({ received: true, ignored: true });
  }

  const configs = new DrizzleWhatsappConfigRepository();
  const reception = new RecevoirMessageCanal(
    new DrizzleFilsVoyageurRepository(),
    new DrizzleMessagesCanalRepository(),
  );
  const tenants = new Map<string, string | null>();
  let traites = 0;
  let echecs = 0;

  for (const evenement of evenements) {
    let tenantId = tenants.get(evenement.phoneNumberId);
    if (tenantId === undefined) {
      tenantId = await configs.tenantPourPhoneNumberId(
        evenement.phoneNumberId,
      );
      tenants.set(evenement.phoneNumberId, tenantId);
    }
    if (!tenantId) continue;

    try {
      if (evenement.genre === "message") {
        await reception.recevoirWhatsApp({ tenantId, message: evenement });
      } else {
        await reception.traiterStatut({ tenantId, statut: evenement });
      }
      traites += 1;
    } catch (erreur) {
      echecs += 1;
      logErreur("webhookWhatsApp", erreur, {
        phoneNumberId: evenement.phoneNumberId,
        genre: evenement.genre,
      });
    }
  }

  if (echecs > 0) {
    // Meta redélivre : les événements déjà traités restent idempotents.
    return json({ ok: false, traites, echecs }, { status: 500 });
  }
  return json({ received: true, traites });
};
