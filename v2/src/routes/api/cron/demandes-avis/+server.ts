/**
 * Demandes d'avis J+1 et J+7 (spec 009, US7 / T150).
 *
 * - J+1 : crée l'invitation (idempotente) ; le message de séjour par défaut
 *   porte déjà le lien d'avis, donc aucun second email n'est envoyé ici.
 * - J+7 : si l'invitation est toujours sans note, envoie un unique rappel avec
 *   le même lien signé, puis marque `rappel_envoye_le`.
 */
import { json } from "@sveltejs/kit";
import { and, eq } from "drizzle-orm";
import { InviterAvisVoyageur } from "@/application/use-cases/gerer-avis-voyageur";
import { ajouterJours } from "@/domain/calendrier";
import { rappelAvisNecessaire } from "@/domain/demande-avis";
import { expirationLienGuide } from "@/domain/guide-voyageur";
import { creerEmailSmtp } from "@/infrastructure/adapters/email-smtp";
import { dbAdmin, withTenant } from "@/infrastructure/db/client";
import { DrizzleAvisVoyageurRepository } from "@/infrastructure/db/repositories/avis-voyageur-repository";
import { reservations, tenants } from "@/infrastructure/db/schema";
import { env } from "@/lib/env";
import { jourParis } from "@/lib/date-paris";
import { creerTokenVoyageur } from "@/lib/voyageur-token";
import { cronSecretValide } from "@/lib/cron-secret";
import { cronAvecJournal } from "@/lib/server/cron-journal";
import {
  envoyerEmailReservation,
  messageDemandeAvis,
} from "@/lib/server/email-reservation";
import { logErreur } from "@/lib/logger";
import type { RequestHandler } from "@sveltejs/kit";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

const handler: RequestHandler = async ({ request, url, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  if (!env.CRON_SECRET) {
    return json(
      { ok: false, erreur: tApi.cronSecretNonConfigure },
      { status: 503 },
    );
  }
  if (!cronSecretValide(request.headers.get("authorization"), env.CRON_SECRET)) {
    return json({ ok: false, erreur: tApi.nonAutorise }, { status: 401 });
  }
  if (!dbAdmin) {
    return json(
      { ok: false, erreur: tApi.baseAdminIndisponible },
      { status: 503 },
    );
  }

  const aujourdHui = jourParis();
  const j1 = ajouterJours(aujourdHui, -1);
  const j7 = ajouterJours(aujourdHui, -7);
  const baseUrl = env.APP_URL?.replace(/\/+$/, "") || "";
  const email = creerEmailSmtp();
  const depot = new DrizzleAvisVoyageurRepository();
  const total = {
    invitesCrees: 0,
    rappelsEnvoyes: 0,
    rappelsIgnores: 0,
    sansEmail: 0,
    echecs: 0,
  };

  const actifs = await dbAdmin
    .select({ id: tenants.id })
    .from(tenants)
    .where(eq(tenants.statut, "actif"));

  for (const tenant of actifs) {
    try {
      const [terminesJ1, terminesJ7] = await Promise.all([
        withTenant(tenant.id, (tx) =>
          tx
            .select()
            .from(reservations)
            .where(
              and(
                eq(reservations.tenantId, tenant.id),
                eq(reservations.fin, j1),
                eq(reservations.statut, "confirmee"),
              ),
            ),
        ),
        withTenant(tenant.id, (tx) =>
          tx
            .select()
            .from(reservations)
            .where(
              and(
                eq(reservations.tenantId, tenant.id),
                eq(reservations.fin, j7),
                eq(reservations.statut, "confirmee"),
              ),
            ),
        ),
      ]);

      for (const reservation of terminesJ1) {
        const { cree } = await new InviterAvisVoyageur(depot).executer({
          tenantId: tenant.id,
          reservationId: reservation.id,
          logementId: reservation.logementId,
          depart: reservation.fin,
          maintenant: `${aujourdHui}T12:00:00.000Z`,
        });
        if (cree) total.invitesCrees += 1;
      }

      for (const reservation of terminesJ7) {
        const invitation = await depot.trouverParReservation(
          tenant.id,
          reservation.id,
        );
        if (!invitation || !rappelAvisNecessaire(invitation)) {
          total.rappelsIgnores += 1;
          continue;
        }
        const destinataire = (reservation.clientEmail ?? "").trim();
        if (!destinataire || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(destinataire)) {
          total.sansEmail += 1;
          continue;
        }
        if (!env.EMAIL_ENABLED) {
          total.rappelsIgnores += 1;
          continue;
        }

        const token = creerTokenVoyageur({
          tenantId: tenant.id,
          logementId: reservation.logementId,
          reservationId: reservation.id,
          exp: expirationLienGuide(reservation.fin),
        });
        const langue =
          reservation.langue && reservation.langue !== "fr"
            ? `?lang=${encodeURIComponent(reservation.langue)}`
            : "";
        const lien = `${baseUrl}/avis/${encodeURIComponent(token)}${langue}`;
        try {
          await envoyerEmailReservation(
            email,
            messageDemandeAvis(
              {
                clientNom: reservation.clientNom ?? "",
                lienGestion: lien,
              },
              reservation.langue,
            ),
            destinataire,
          );
          await depot.mettreAJour(tenant.id, {
            ...invitation,
            rappelEnvoyeLe: new Date().toISOString(),
          });
          total.rappelsEnvoyes += 1;
        } catch (erreur) {
          total.echecs += 1;
          logErreur("demandesAvis.rappel", erreur, {
            tenantId: tenant.id,
            reservationId: reservation.id,
          });
        }
      }
    } catch (erreur) {
      total.echecs += 1;
      logErreur("demandesAvis.tenant", erreur, { tenantId: tenant.id });
    }
  }

  return json({ ok: true, jour: aujourdHui, j1, j7, ...total });
};

export const POST = cronAvecJournal("demandes-avis", handler, {
  statutsIgnores: [503],
});
export const GET = POST;
