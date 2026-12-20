import { json } from "@sveltejs/kit";
import { db } from "@/infrastructure/db/client";
import { tenants } from "@/infrastructure/db/schema";
import { DrizzleFichesPoliceRepository } from "@/infrastructure/db/repositories/fiches-police-repository";
import { cronSecretValide } from "@/lib/cron-secret";
import { env } from "@/lib/env";
import { logErreur } from "@/lib/logger";
import { cronAvecJournal } from "@/lib/server/cron-journal";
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

  try {
    const lignes = await db.select({ id: tenants.id }).from(tenants);
    const repo = new DrizzleFichesPoliceRepository();
    const maintenant = new Date();
    let supprimees = 0;
    for (const tenant of lignes) {
      supprimees += await repo.purgerExpirees(tenant.id, maintenant);
    }
    return json({ ok: true, supprimees });
  } catch (error) {
    logErreur("cronPurgePolice", error);
    return json({ ok: false, erreur: tApi.erreurPurge }, { status: 500 });
  }
};

// Journal d'exécution (spec 006, FR-001).
export const POST = cronAvecJournal("purge-police", handler);
