import { env } from "@/lib/env";
import { logErreur, logInfo } from "@/lib/logger";
import { executerCyclePlanifie } from "./contexte-requete";
import { executerCycleIcs } from "./ics-sync";
import { processusWorker, workerActif } from "./role-processus";

let timer: NodeJS.Timeout | null = null;
let demarre = false;
let arret = false;
let enCours = false;

function planificateurActif(): boolean {
  const serverless = Boolean(
    process.env.NETLIFY ||
      process.env.VERCEL ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.LAMBDA_TASK_ROOT ||
      process.env.CF_PAGES,
  );
  if (serverless) return false;
  // Spec 011 (FR-005) : côté web, le planificateur s'arrête quand le worker
  // est déployé ; côté worker, il démarre même sans flag web explicite.
  if (!processusWorker() && workerActif()) return false;
  if (processusWorker()) return true;
  return (
    env.ICS_SCHEDULER_ENABLED === "true" ||
    env.ICS_SCHEDULER_ENABLED === "1"
  );
}

export function demarrerPlanificateurIcs(): void {
  if (demarre) return;
  demarre = true;
  arret = false;

  if (!planificateurActif()) {
    logInfo("ics.scheduler.inactif", {
      raison: processusWorker()
        ? "Rôle worker sans planificateur ICS (serverless)."
        : "ICS_SCHEDULER_ENABLED non activé, hébergement serverless, ou worker déployé (spec 011) — utiliser /api/cron/sync-ota ou le worker.",
    });
    return;
  }

  logInfo("ics.scheduler.demarre", {
    tickSecondes: env.ICS_SYNC_TICK_SECONDS,
    intervalleMinutes: env.ICS_SYNC_INTERVAL_MINUTES,
    concurrence: env.ICS_SYNC_CONCURRENCE,
  });

  const boucle = async () => {
    if (arret) return;
    if (!enCours) {
      enCours = true;
      try {
        // FR-021 : le cycle porte son propre identifiant de trace, comme une
        // requête — ses lignes de journal restent corrélables entre elles.
        await executerCyclePlanifie("sync-ota", () => executerCycleIcs());
      } catch (erreur) {
        logErreur("ics.scheduler.cycle", erreur);
      } finally {
        enCours = false;
      }
    }
    if (!arret) {
      timer = setTimeout(boucle, env.ICS_SYNC_TICK_SECONDS * 1_000);
      timer.unref?.();
    }
  };

  timer = setTimeout(boucle, 5_000);
  timer.unref?.();
}

export function arreterPlanificateurIcs(): void {
  arret = true;
  if (timer) {
    clearTimeout(timer);
    timer = null;
  }
}

process.once("SIGTERM", arreterPlanificateurIcs);
process.once("SIGINT", arreterPlanificateurIcs);
