import { json } from "@sveltejs/kit";
import { RelancerFacturesEchues } from "@/application/use-cases/relancer-factures-echues";
import { ajouterJours } from "@/domain/calendrier";
import { creerEmailSmtp } from "@/infrastructure/adapters/email-smtp";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleFactureRepository } from "@/infrastructure/db/repositories/facture-repository";
import { DrizzlePaiementRepository } from "@/infrastructure/db/repositories/paiement-repository";
import { DrizzleRelanceFactureRepository } from "@/infrastructure/db/repositories/relance-facture-repository";
import { DrizzleTenantRepository } from "@/infrastructure/db/repositories/tenant-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { cronSecretValide } from "@/lib/cron-secret";
import { jourParis } from "@/lib/date-paris";
import { env } from "@/lib/env";
import { cronAvecJournal } from "@/lib/server/cron-journal";
import { logErreur } from "@/lib/logger";
import type { RequestHandler } from "@sveltejs/kit";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

const handler: RequestHandler = async ({ request, url, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  if (!env.CRON_SECRET) {
    return json({ ok: false, erreur: tApi.cronSecretNonConfigure }, { status: 503 });
  }
  if (!env.RELANCE_AUTO_ENABLED) {
    return json({ ok: false, erreur: tApi.relancesAutoDesactivees }, { status: 503 });
  }
  if (!cronSecretValide(request.headers.get("authorization"), env.CRON_SECRET)) {
    return json({ ok: false, erreur: tApi.nonAutorise }, { status: 401 });
  }

  const jour = jourParis();
  const echeancesAutorisees = [1, 7, 15, 30].map((decalage) => ajouterJours(jour, -decalage));
  const tenants = await new DrizzleTenantRepository().listerIdsActifs();
  const total = { envoyees: 0, dejaRelancees: 0, sansEmail: 0, echecs: 0 };
  let echecsTenants = 0;

  for (const tenantId of tenants) {
    try {
      const resultat = await new RelancerFacturesEchues(
        new DrizzleFactureRepository(),
        new DrizzlePaiementRepository(),
        new DrizzleRelanceFactureRepository(),
        new DrizzleTenantRepository(),
        creerEmailSmtp(),
      ).executer({ tenantId, jour, baseUrl: env.APP_URL, echeancesAutorisees });

      total.envoyees += resultat.envoyees;
      total.dejaRelancees += resultat.dejaRelancees;
      total.sansEmail += resultat.sansEmail;
      total.echecs += resultat.echecs;

      if (resultat.envoyees > 0 || resultat.echecs > 0) {
        await withTenant(tenantId, (tx) =>
          tx.insert(auditLogs).values({
            tenantId,
            qui: "cron",
            action: "facture.relances.auto",
            cible: jour,
            ref: String(resultat.envoyees),
            payload: { ...resultat },
          }),
        );
      }
    } catch (error) {
      echecsTenants += 1;
      logErreur("cronRelances.tenant", error, { tenantId });
    }
  }

  return json({ ok: true, jour, ...total, echecsTenants });
};

// Journal d'exécution (spec 006, FR-001). Module désactivé (503) = ignoré.
export const POST = cronAvecJournal("relances", handler, {
  statutsIgnores: [503],
});
export const GET = POST;
