/**
 * API v1 — historique des snapshots journaliers.
 *
 * Lecture seule, scope `statistiques:lire`. Les valeurs sont celles figées par
 * le cron `snapshots` ; une date sans snapshot n'apparaît pas.
 */
import { ajouterJours } from "@/domain/calendrier";
import { DrizzleStatistiquesSnapshotsRepository } from "@/infrastructure/db/repositories/statistiques-snapshots-repository";
import { authentifierApi, erreurApi } from "@/lib/server/api-auth";
import { erreurInterne } from "@/lib/server/api-v1";
import { jourParis } from "@/lib/date-paris";
import type { RequestHandler } from "./$types";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

const DATE = /^\d{4}-\d{2}-\d{2}$/;

export const GET: RequestHandler = async ({ request, url, locals, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  const auth = await authentifierApi(
    { request, url, locals },
    "statistiques:lire",
  );
  if (!auth.ok) return auth.reponse;

  const fin = url.searchParams.get("fin")?.trim() || jourParis();
  const debut =
    url.searchParams.get("debut")?.trim() || ajouterJours(fin, -30);
  if (!DATE.test(debut) || !DATE.test(fin) || debut > fin) {
    return erreurApi(
      400,
      "parametre_invalide",
      tApi.parametresDates,
      auth.requestId,
      auth.headers,
    );
  }

  try {
    const lignes = await new DrizzleStatistiquesSnapshotsRepository().lister(
      auth.cle.tenantId,
      debut,
      fin,
    );
    const parDate = new Map<
      string,
      { date: string; kpis: Record<string, number> }
    >();
    for (const ligne of lignes) {
      const entree = parDate.get(ligne.date) ?? {
        date: ligne.date,
        kpis: {},
      };
      entree.kpis[ligne.kpi] = ligne.valeur;
      parDate.set(ligne.date, entree);
    }
    return new Response(
      JSON.stringify({
        data: {
          debut,
          fin,
          jours: [...parDate.values()],
        },
      }),
      {
        status: 200,
        headers: {
          ...auth.headers,
          "content-type": "application/json; charset=utf-8",
          "cache-control": "private, no-store",
        },
      },
    );
  } catch (erreur) {
    return erreurInterne(auth.requestId, auth.headers, erreur, langue);
  }
};
