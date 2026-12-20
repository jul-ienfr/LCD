/**
 * Abonnement aux notifications push (spec 009, US10 / T192).
 *
 * GET renvoie la clé publique VAPID ; POST enregistre l'abonnement du
 * navigateur pour l'utilisateur connecté ; DELETE le retire.
 */
import { json } from "@sveltejs/kit";
import { abonnementPushValide } from "@/domain/push-notification";
import { DrizzlePushSubscriptionRepository } from "@/infrastructure/db/repositories/push-subscription-repository";
import { pushDisponible, creerEnvoyeurPush } from "@/lib/server/web-push";
import { logErreur } from "@/lib/logger";
import { langueRequete } from "@/lib/server/langue";
import { traductionsModules } from "@/lib/i18n-staff";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { RequestHandler } from "./$types";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

const ROLES = ["admin", "hote", "comptable", "operateur"] as const;

export const GET: RequestHandler = (event) => {
  requireRole(event, ROLES);
  const envoyeur = creerEnvoyeurPush();
  if (!envoyeur) {
    return json({ ok: false, disponible: false, publicKey: null });
  }
  return json({
    ok: true,
    disponible: true,
    publicKey: envoyeur.publicKey,
  });
};

export const POST: RequestHandler = async (event) => {
  const langue = langueRequete(event);
  const tApi = traductionsApiInterne(langue);
  const session = requireRole(event, ROLES);
  const tenantId = tenantIdDeSession(session);
  const t = traductionsModules(langueRequete(event));
  if (!pushDisponible()) {
    return json(
      { ok: false, message: tApi.notificationsPushNonConfigurees },
      { status: 503 },
    );
  }

  let corps: {
    endpoint?: unknown;
    keys?: { p256dh?: unknown; auth?: unknown };
  };
  try {
    corps = (await event.request.json()) as typeof corps;
  } catch {
    return json({ ok: false, message: tApi.jsonInvalide }, { status: 400 });
  }
  const abonnement = {
    endpoint: corps.endpoint,
    p256dh: corps.keys?.p256dh,
    auth: corps.keys?.auth,
  };
  if (!abonnementPushValide(abonnement)) {
    return json(
      { ok: false, message: tApi.abonnementPushInvalide },
      { status: 422 },
    );
  }

  try {
    await new DrizzlePushSubscriptionRepository().enregistrer({
      tenantId,
      userId: session.user.id,
      endpoint: abonnement.endpoint,
      p256dh: abonnement.p256dh,
      auth: abonnement.auth,
      userAgent: event.request.headers.get("user-agent"),
    });
    return json({ ok: true });
  } catch (error) {
    logErreur("push.abonnement", error, { tenantId });
    return json(
      { ok: false, message: t.enregistrementImpossible },
      { status: 500 },
    );
  }
};

export const DELETE: RequestHandler = async (event) => {
  const langue = langueRequete(event);
  const tApi = traductionsApiInterne(langue);
  const session = requireRole(event, ROLES);
  const tenantId = tenantIdDeSession(session);
  let endpoint = "";
  try {
    const corps = (await event.request.json()) as { endpoint?: unknown };
    endpoint = typeof corps.endpoint === "string" ? corps.endpoint : "";
  } catch {
    return json({ ok: false, message: tApi.jsonInvalide }, { status: 400 });
  }
  if (!endpoint) {
    return json({ ok: false, message: tApi.endpointManquant }, { status: 422 });
  }
  try {
    const supprime = await new DrizzlePushSubscriptionRepository().supprimer(
      tenantId,
      session.user.id,
      endpoint,
    );
    return json({ ok: true, supprime });
  } catch (error) {
    logErreur("push.desabonnement", error, { tenantId });
    return json({ ok: false, message: tApi.suppressionImpossible }, { status: 500 });
  }
};
