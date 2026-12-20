import { json } from "@sveltejs/kit";
import { DrizzleFluxIcsRepository } from "@/infrastructure/db/repositories/flux-ics-repository";
import { cronSecretValide } from "@/lib/cron-secret";
import { env } from "@/lib/env";
import { logErreur } from "@/lib/logger";
import type { RequestHandler } from "./$types";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

export const GET: RequestHandler = async ({ request, url, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  if (!env.CRON_SECRET) {
    return json({ ok: false, erreur: tApi.cronSecretNonConfigure }, { status: 503 });
  }
  if (!cronSecretValide(request.headers.get("authorization"), env.CRON_SECRET)) {
    return json({ ok: false, erreur: tApi.nonAutorise }, { status: 401 });
  }

  try {
    const sante = await new DrizzleFluxIcsRepository().resumeSanteGlobal(
      new Date(),
      10,
    );
    return json({
      ok: sante.enErreur === 0 && sante.enRetard === 0,
      ...sante,
      horodatage: new Date().toISOString(),
    });
  } catch (error) {
    logErreur("ics.sante", error);
    return json({ ok: false, erreur: tApi.santeIcsIndisponible }, { status: 500 });
  }
};
