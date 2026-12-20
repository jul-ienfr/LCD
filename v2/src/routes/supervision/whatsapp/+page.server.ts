/**
 * Supervision — configuration WhatsApp par espace (spec 009, US5 / T110b).
 *
 * Le super-admin associe un `phone_number_id` Meta à un tenant et active la
 * réception. Aucun secret n'est saisi ici : le jeton d'envoi, le secret
 * d'application et le verify token restent dans l'environnement du serveur.
 * Chaque changement est tracé dans l'audit du tenant.
 */
import { fail } from "@sveltejs/kit";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleSupervisionRepository } from "@/infrastructure/db/repositories/supervision-repository";
import { DrizzleWhatsappConfigRepository } from "@/infrastructure/db/repositories/whatsapp-config-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { logErreur } from "@/lib/logger";
import { requireSuperAdmin } from "@/lib/server/session";
import { langueRequete } from "@/lib/server/langue";
import { traductionsWhatsapp } from "@/lib/i18n-staff";
import type { Actions, PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  const langue = langueRequete(event);
  requireSuperAdmin(event);
  const tenants = await new DrizzleSupervisionRepository().listerTenants();
  const depot = new DrizzleWhatsappConfigRepository();
  const espaces = [];
  for (const tenant of tenants ?? []) {
    const config = await depot.trouverParTenant(tenant.id);
    espaces.push({
      id: tenant.id,
      slug: tenant.slug,
      nom: tenant.nom,
      phoneNumberId: config?.phoneNumberId ?? "",
      actif: config?.actif ?? false,
    });
  }
  return { espaces, t: traductionsWhatsapp(langue) };
};

export const actions: Actions = {
  enregistrer: async (event) => {
    const session = requireSuperAdmin(event);
    const t = traductionsWhatsapp(langueRequete(event));
    const donnees = await event.request.formData();
    const tenantId = String(donnees.get("tenantId") ?? "").trim();
    const phoneNumberId = String(donnees.get("phoneNumberId") ?? "").trim();
    const actif = donnees.get("actif") === "on";
    if (!tenantId) return fail(400, { erreur: t.espaceManquant });
    if (actif && !phoneNumberId) {
      return fail(400, {
        erreur: t.numeroRequis,
      });
    }
    try {
      if (phoneNumberId) {
        await new DrizzleWhatsappConfigRepository().enregistrer({
          tenantId,
          phoneNumberId,
          actif,
        });
      } else {
        await new DrizzleWhatsappConfigRepository().basculer(
          tenantId,
          actif,
        );
      }
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email ?? "super-admin",
          action: "tenant.whatsapp",
          cible: tenantId,
          ref: "whatsapp",
          payload: { phoneNumberId, actif },
        }),
      );
      return { ok: true };
    } catch (erreur) {
      logErreur("supervision.whatsapp.enregistrer", erreur, { tenantId });
      return fail(500, { erreur: t.enregistrementImpossible });
    }
  },
};
