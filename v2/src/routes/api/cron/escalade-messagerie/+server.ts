import { json, type RequestHandler } from "@sveltejs/kit";
import { cronSecretValide } from "@/lib/cron-secret";
import { env } from "@/lib/env";
import { logErreur } from "@/lib/logger";
import { cronAvecJournal } from "@/lib/server/cron-journal";
import { verifierEscaladeMessagerie } from "@/lib/server/escalade-messagerie";
import { lireReglesEscalade } from "@/lib/server/regles-escalade";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

const handler: RequestHandler = async ({ request, url, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  // Même contrat que les autres crons (FR-001/FR-050) : sans secret
  // configuré la route se coupe, avec un secret invalide elle refuse.
  if (!env.CRON_SECRET) {
    return json(
      { ok: false, erreur: tApi.cronSecretNonConfigure },
      { status: 503 },
    );
  }
  if (!cronSecretValide(request.headers.get("authorization"), env.CRON_SECRET)) {
    return json({ ok: false, erreur: tApi.nonAutorise }, { status: 401 });
  }

  try {
    const regles = await lireReglesEscalade();
    const resultat = await verifierEscaladeMessagerie(new Date(), regles);
    return json({ ok: true, ...resultat });
  } catch (error) {
    logErreur("cronEscaladeMessagerie", error);
    return json(
      { ok: false, erreur: tApi.erreurEscalade },
      { status: 500 },
    );
  }
};

export const POST = cronAvecJournal("escalade-messagerie", handler);
export const GET = POST;
