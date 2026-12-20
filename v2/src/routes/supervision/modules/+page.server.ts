/**
 * Spec 006 (T011/SC-011) — modules activables par tenant.
 *
 * Le super-admin active ou désactive chaque module d'un espace ; l'effet est
 * celui du prochain chargement, sans cache intermédiaire, et il est tracé dans
 * l'audit. La fermeture réelle est appliquée par le hook via
 * `@/domain/modules-tenant` : les routes du module répondent 403 (API) ou
 * renvoient au tableau de bord avec un motif (pages). Aucun flag écrit =
 * aucun module fermé.
 */
import { fail } from "@sveltejs/kit";
import {
  FLAGS_TENANT,
  type FlagTenant,
  validerFlags,
} from "@/lib/server/feature-flags";
import { ROUTES_MODULES } from "@/domain/modules-tenant";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleSupervisionRepository } from "@/infrastructure/db/repositories/supervision-repository";
import { DrizzleTenantRepository } from "@/infrastructure/db/repositories/tenant-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { logErreur } from "@/lib/logger";
import { requireSuperAdmin } from "@/lib/server/session";
import { langueRequete } from "@/lib/server/langue";
import { traductionsNavigation } from "@/lib/i18n-nav";
import { traductionsModules } from "@/lib/i18n-staff";
import type { Actions, PageServerLoad } from "./$types";

/** Clés du catalogue staff (`supervisionModules`) pour chaque module. */
const CLES_MODULE: Record<FlagTenant, { nom: string; detail: string }> = {
  distribution: { nom: "distributionNom", detail: "distributionDetail" },
  site_paiement: { nom: "sitePaiementNom", detail: "sitePaiementDetail" },
  inbox: { nom: "inboxNom", detail: "inboxDetail" },
  pricing: { nom: "pricingNom", detail: "pricingDetail" },
  reporting: { nom: "reportingNom", detail: "reportingDetail" },
  api: { nom: "apiNom", detail: "apiDetail" },
  integrations: { nom: "integrationsNom", detail: "integrationsDetail" },
};

export const load: PageServerLoad = async (event) => {
  requireSuperAdmin(event);
  const langue = langueRequete(event);
  const t = traductionsModules(langue);
  const repo = new DrizzleTenantRepository();
  const tenants = await new DrizzleSupervisionRepository().listerTenants();
  const espaces = [];
  for (const tenant of tenants ?? []) {
    espaces.push({
      id: tenant.id,
      slug: tenant.slug,
      nom: tenant.nom,
      flags: await repo.lireFlags(tenant.id),
    });
  }
  return {
    tNav: traductionsNavigation(langue),
    t,
    espaces,
    flags: FLAGS_TENANT.map((flag) => ({
      cle: flag,
      nom: t[CLES_MODULE[flag].nom as keyof typeof t],
      detail: t[CLES_MODULE[flag].detail as keyof typeof t],
      /** Chemins réellement fermés par la désactivation de ce module. */
      ferme: ROUTES_MODULES.filter((entree) => entree.module === flag).map(
        (entree) => entree.prefixe,
      ),
    })),
  };
};

export const actions = {
  enregistrer: async (event) => {
    const session = requireSuperAdmin(event);
    const t = traductionsModules(langueRequete(event));
    const donnees = await event.request.formData();
    const tenantId = String(donnees.get("tenantId") ?? "");
    if (!tenantId) {
      return fail(400, { erreur: t.espaceManquant });
    }
    const flags: Record<string, boolean> = {};
    for (const flag of FLAGS_TENANT) {
      flags[flag] = donnees.get(`flag.${flag}`) === "on";
    }
    const valides = validerFlags(flags);
    if (!valides) {
      return fail(400, { erreur: t.flagsInvalides });
    }
    try {
      await new DrizzleTenantRepository().ecrireFlags(tenantId, valides);
      // Aucun cache à invalider : le hook relit les flags à chaque requête,
      // donc la fermeture s'applique dès le chargement suivant.
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email ?? "super-admin",
          action: "tenant.flags",
          cible: tenantId,
          ref: "modules",
          payload: { flags: valides },
        }),
      );
      return { ok: true };
    } catch (erreur) {
      logErreur("supervision.modules.enregistrer", erreur, { tenantId });
      return fail(500, { erreur: t.enregistrementImpossible });
    }
  },
} satisfies Actions;
