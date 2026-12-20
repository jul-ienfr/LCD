import { json } from "@sveltejs/kit";
import { cronSecretValide } from "@/lib/cron-secret";
import { env } from "@/lib/env";
import { cronAvecJournal } from "@/lib/server/cron-journal";
import { executerPlanificationMessages } from "@/lib/server/planificateur-messages";
import type { RequestHandler } from "@sveltejs/kit";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

/**
 * Prépare les brouillons de messages de séjour dus aujourd'hui
 * (J-7, J-1, arrivée, départ, J+1) pour tous les tenants actifs.
 * `?simulation=1` compte les candidats sans écrire ; `?date=AAAA-MM-JJ`
 * rejoue une date. Aucun message n'est envoyé par ce cron.
 */
async function executer(request: Request, url: URL) {
  const langue = langueRequeteApi({ request, url });
  const tApi = traductionsApiInterne(langue);
  if (!env.CRON_SECRET) {
    return json({ ok: false, erreur: tApi.cronSecretNonConfigure }, { status: 503 });
  }
  if (!cronSecretValide(request.headers.get("authorization"), env.CRON_SECRET)) {
    return json({ ok: false, erreur: tApi.nonAutorise }, { status: 401 });
  }
  if (!env.MESSAGES_AUTO_ENABLED) {
    return json(
      {
        ok: false,
        erreur: tApi.messagesAutoDesactives,
      },
      { status: 503 },
    );
  }

  const date = url.searchParams.get("date") ?? undefined;
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return json({ ok: false, erreur: tApi.dateInvalideFormat }, { status: 400 });
  }
  const simulation = url.searchParams.get("simulation") === "1";
  const resultat = await executerPlanificationMessages({
    ...(date ? { date } : {}),
    ...(simulation ? { simulation: true } : {}),
  });
  return json({ ok: true, date: date ?? "aujourd'hui", simulation, ...resultat });
}

export const GET: RequestHandler = cronAvecJournal(
  "messages-auto",
  ({ request, url }) => executer(request, url),
  { statutsIgnores: [503] },
);
export const POST: RequestHandler = cronAvecJournal(
  "messages-auto",
  ({ request, url }) => executer(request, url),
  { statutsIgnores: [503] },
);
