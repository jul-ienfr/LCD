/**
 * Push quotidien (spec 009, US10 / T193) : un résumé par appareil abonné.
 *
 * Rien n'est envoyé quand il n'y a ni message non lu, ni arrivée, ni départ.
 * Un abonnement expiré (404/410) est supprimé et n'empêche pas les autres
 * envois. Sans clés VAPID, le cron répond 503 comme les modules désactivés.
 */
import { json } from "@sveltejs/kit";
import { and, count, eq, isNull } from "drizzle-orm";
import { construireNotificationJournee } from "@/domain/push-notification";
import { dbAdmin, withTenant } from "@/infrastructure/db/client";
import { DrizzlePushSubscriptionRepository } from "@/infrastructure/db/repositories/push-subscription-repository";
import { messagesVoyageur, reservations, tenants } from "@/infrastructure/db/schema";
import { cronSecretValide } from "@/lib/cron-secret";
import { jourParis } from "@/lib/date-paris";
import { env } from "@/lib/env";
import { cronAvecJournal } from "@/lib/server/cron-journal";
import { logErreur } from "@/lib/logger";
import { pushDisponible, creerEnvoyeurPush } from "@/lib/server/web-push";
import type { RequestHandler } from "@sveltejs/kit";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

const handler: RequestHandler = async ({ request, url, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  if (!env.CRON_SECRET) {
    return json({ ok: false, erreur: tApi.cronSecretNonConfigure }, { status: 503 });
  }
  if (!cronSecretValide(request.headers.get("authorization"), env.CRON_SECRET)) {
    return json({ ok: false, erreur: tApi.nonAutorise }, { status: 401 });
  }
  const envoyeur = creerEnvoyeurPush();
  if (!pushDisponible() || !envoyeur) {
    return json(
      { ok: false, erreur: tApi.notificationsPushNonConfigurees },
      { status: 503 },
    );
  }
  if (!dbAdmin) {
    return json(
      { ok: false, erreur: tApi.baseAdminIndisponible },
      { status: 503 },
    );
  }

  const aujourdHui = jourParis();
  const depot = new DrizzlePushSubscriptionRepository();
  const actifs = await dbAdmin
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.statut, "actif"));

  const total = { tenants: 0, abonnes: 0, envoyes: 0, expires: 0, echecs: 0 };

  for (const tenant of actifs) {
    try {
      const abonnements = await depot.listerParTenant(tenant.id);
      if (abonnements.length === 0) continue;
      total.tenants += 1;

      const resume = await withTenant(tenant.id, async (tx) => {
        const [messages] = await tx
          .select({ n: count() })
          .from(messagesVoyageur)
          .where(
            and(
              eq(messagesVoyageur.tenantId, tenant.id),
              eq(messagesVoyageur.sens, "entrant"),
              isNull(messagesVoyageur.luAt),
            ),
          );
        const [arrivees] = await tx
          .select({ n: count() })
          .from(reservations)
          .where(
            and(
              eq(reservations.tenantId, tenant.id),
              eq(reservations.debut, aujourdHui),
              eq(reservations.statut, "confirmee"),
            ),
          );
        const [departs] = await tx
          .select({ n: count() })
          .from(reservations)
          .where(
            and(
              eq(reservations.tenantId, tenant.id),
              eq(reservations.fin, aujourdHui),
              eq(reservations.statut, "confirmee"),
            ),
          );
        return {
          messagesNonLus: Number(messages?.n ?? 0),
          arrivees: Number(arrivees?.n ?? 0),
          departs: Number(departs?.n ?? 0),
        };
      });

      const notification = construireNotificationJournee(resume);
      if (!notification) continue;

      for (const abonnement of abonnements) {
        total.abonnes += 1;
        try {
          const resultat = await envoyeur.envoyer(
            {
              endpoint: abonnement.endpoint,
              keys: { p256dh: abonnement.p256dh, auth: abonnement.auth },
            },
            notification,
          );
          if (resultat === "expire") {
            total.expires += 1;
            await depot.supprimerParEndpoint(tenant.id, abonnement.endpoint);
          } else {
            total.envoyes += 1;
          }
        } catch (error) {
          total.echecs += 1;
          logErreur("cronPush.abonnement", error, {
            tenantId: tenant.id,
            endpoint: abonnement.endpoint.slice(0, 80),
          });
        }
      }
    } catch (error) {
      total.echecs += 1;
      logErreur("cronPush.tenant", error, { tenantId: tenant.id });
    }
  }

  return json({ ok: true, jour: aujourdHui, ...total });
};

export const POST = cronAvecJournal("push", handler, {
  statutsIgnores: [503],
});
export const GET = POST;
