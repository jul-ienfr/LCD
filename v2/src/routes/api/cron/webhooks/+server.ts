import { json } from "@sveltejs/kit";
import { LivrerWebhooks } from "@/application/use-cases/livrer-webhooks";
import { creerWebhookHttp } from "@/infrastructure/adapters/webhook-http";
import { DrizzleWebhookRepository } from "@/infrastructure/db/repositories/webhook-repository";
import { cronSecretValide } from "@/lib/cron-secret";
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
  if (!cronSecretValide(request.headers.get("authorization"), env.CRON_SECRET)) {
    return json({ ok: false, erreur: tApi.nonAutorise }, { status: 401 });
  }

  try {
    const resultat = await new LivrerWebhooks(
      new DrizzleWebhookRepository(),
      creerWebhookHttp(),
    ).executer({ limit: 25 });
    return json({ ok: true, ...resultat });
  } catch (error) {
    logErreur("cronWebhooks", error);
    return json({ ok: false, erreur: tApi.erreurLivraisons }, { status: 500 });
  }
};

// Journal d'exécution (spec 006, FR-001).
export const POST = cronAvecJournal("webhooks", handler);
export const GET = POST;
