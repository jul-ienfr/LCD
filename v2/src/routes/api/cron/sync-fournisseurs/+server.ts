import { json } from "@sveltejs/kit";
import { codeFournisseurValide } from "@/domain/fournisseur";
import { cronSecretValide } from "@/lib/cron-secret";
import { env } from "@/lib/env";
import { cronAvecJournal } from "@/lib/server/cron-journal";
import { traiterDemandesSync } from "@/lib/server/fournisseur-outbox";
import { executerCycleFournisseurs } from "@/lib/server/fournisseur-sync";
import { logErreur } from "@/lib/logger";
import { langueRequete } from "@/lib/server/langue";
import { traductionsFournisseurs } from "@/lib/i18n-staff";
import type { RequestHandler } from "@sveltejs/kit";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

const handler: RequestHandler = async (event) => {
  const langue = langueRequete(event);
  const tApi = traductionsApiInterne(langue);
  const { request, url } = event;
  const t = traductionsFournisseurs(langueRequete(event));
  if (!env.CRON_SECRET) {
    return json(
      { ok: false, erreur: tApi.cronSecretNonConfigure },
      { status: 503 },
    );
  }
  if (!cronSecretValide(request.headers.get("authorization"), env.CRON_SECRET)) {
    return json({ ok: false, erreur: tApi.nonAutorise }, { status: 401 });
  }

  const code = url.searchParams.get("fournisseur");
  if (code && !codeFournisseurValide(code)) {
    return json({ ok: false, erreur: t.fournisseurInconnu }, { status: 400 });
  }

  try {
    const resultat = await executerCycleFournisseurs({
      force: url.searchParams.get("force") === "1",
      code: code && codeFournisseurValide(code) ? code : undefined,
      limite: Number(url.searchParams.get("limite")) || undefined,
    });
    const demandes = await traiterDemandesSync({ limite: 20 });
    return json(
      {
        ok: resultat.erreurs === 0 && resultat.ownerDisponible,
        ...resultat,
        demandes,
      },
      { status: resultat.ownerDisponible ? 200 : 503 },
    );
  } catch (error) {
    logErreur("cronSyncFournisseurs", error);
    return json(
      { ok: false, erreur: tApi.erreurSynchronisationFournisseurs },
      { status: 500 },
    );
  }
};

// Les planificateurs externes utilisent GET ou POST : même handler, même
// vérification du secret. Le 503 « owner indisponible » est une panne
// d'infrastructure : il reste une erreur de tâche.
export const POST = cronAvecJournal("sync-fournisseurs", handler);
export const GET = POST;
