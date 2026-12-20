/**
 * Journalisation des tâches planifiées externes (spec 006, FR-001).
 *
 * Deux tâches du référentiel ne sont pas des routes HTTP déclenchées par un
 * cron de l'application : `sauvegarde` et `restauration-controle` tournent
 * sur le serveur (ou dans GitHub Actions) via `backup-vps.sh` et
 * `verifier-restauration.sh`. Sans ce point d'entrée, elles resteraient
 * invisibles au contrôle d'absence à 2× la cadence (FR-002) : un backup qui
 * cesse de tourner ne produirait aucune alerte.
 *
 * Chaque script poste ici son résultat après coup :
 *   POST /api/cron/journaliser-tache
 *   Authorization: Bearer $CRON_SECRET
 *   { "tache": "sauvegarde", "statut": "ok", "debut": "...", "fin": "...",
 *     "compteurs": {...}, "erreur": null }
 *
 * La ligne est écrite avec `executerTache` (même journal que les crons) et la
 * route ne fait rien d'autre : elle n'exécute pas la tâche elle-même.
 */
import { json, type RequestHandler } from "@sveltejs/kit";
import { cronSecretValide } from "@/lib/cron-secret";
import { env } from "@/lib/env";
import { logErreur } from "@/lib/logger";
import { executerTache } from "@/lib/server/journal-execution";
import { tacheParNom } from "@/lib/server/registre-taches";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";
import { formaterMessage as tf } from "@/lib/i18n/message";

/** Seules les tâches sans route HTTP sont journalisables ici. */
const TACHES_EXTERNES = new Set(["sauvegarde", "restauration-controle"]);

interface Corps {
  tache?: unknown;
  statut?: unknown;
  debut?: unknown;
  fin?: unknown;
  compteurs?: unknown;
  erreur?: unknown;
}

function compteursValides(valeur: unknown): Record<string, number> {
  if (typeof valeur !== "object" || valeur === null || Array.isArray(valeur)) {
    return {};
  }
  const sortie: Record<string, number> = {};
  for (const [cle, brut] of Object.entries(valeur as Record<string, unknown>)) {
    const n = Number(brut);
    if (Number.isFinite(n)) sortie[cle.slice(0, 64)] = n;
  }
  return sortie;
}

/** Date ISO acceptée si elle est réellement lisible ; sinon `undefined`. */
function dateValide(valeur: unknown): Date | undefined {
  if (typeof valeur !== "string" || valeur.trim() === "") return undefined;
  const date = new Date(valeur);
  return Number.isNaN(date.getTime()) ? undefined : date;
}

export const POST: RequestHandler = async ({ request, url, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  if (!env.CRON_SECRET) {
    return json(
      { ok: false, erreur: tApi.cronSecretNonConfigure },
      { status: 503 },
    );
  }
  if (!cronSecretValide(request.headers.get("authorization"), env.CRON_SECRET)) {
    return json({ ok: false, erreur: tApi.nonAutorise }, { status: 401 });
  }

  let corps: Corps;
  try {
    corps = (await request.json()) as Corps;
  } catch {
    return json({ ok: false, erreur: tApi.corpsJsonInvalide }, { status: 400 });
  }

  const nom = typeof corps.tache === "string" ? corps.tache.trim() : "";
  if (!TACHES_EXTERNES.has(nom)) {
    return json(
      {
        ok: false,
        erreur:
          tApi.tacheInconnue,
      },
      { status: 400 },
    );
  }
  const reference = tacheParNom(nom);
  if (!reference) {
    return json(
      {
        ok: false,
        erreur: tf(tApi.tacheAbsenteReferentiel, { tache: nom }, langue),
      },
      { status: 500 },
    );
  }

  const statutDemande = corps.statut === "erreur" ? "erreur" : corps.statut === "ignore" ? "ignore" : "ok";
  const erreur = typeof corps.erreur === "string" ? corps.erreur.slice(0, 2000) : null;
  const compteurs = compteursValides(corps.compteurs);
  const debut = dateValide(corps.debut);
  const fin = dateValide(corps.fin);

  try {
    await executerTache(
      nom,
      "script",
      async () => {
        if (statutDemande === "erreur") {
          // `executerTache` clôt en `erreur` et relaie : on laisse remonter.
          throw new Error(erreur ?? tApi.tacheSignaleeEchec);
        }
        return {
          valeur: null,
          statut: statutDemande === "ignore" ? "ignore" : "ok",
          compteurs,
        };
      },
      { debut, fin },
    );
  } catch (cause) {
    // L'erreur a été journalisée dans `executions_taches` par `executerTache` :
    // la réponse confirme l'enregistrement, pas la réussite de la tâche.
    logErreur("journaliser-tache.signalement-erreur", cause, { tache: nom });
    return json({ ok: true, tache: nom, statut: "erreur" }, { status: 202 });
  }

  return json({ ok: true, tache: nom, statut: statutDemande }, { status: 201 });
};
