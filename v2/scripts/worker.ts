/**
 * Conteneur de fond LCD (spec 011, US2 / T020-T022).
 *
 * Même image que le web (`tools`, `tsx`), autre commande : aucun port public,
 * `MIGRATION_DATABASE_URL` vide côté compose. Ce processus porte :
 *  - les planificateurs métier (ICS, fournisseurs + réconciliation,
 *    contrôle d'absence) — les mêmes fonctions que le monolithe, verrous à
 *    bail inchangés ;
 *  - un drainage rapide de la file durable (`jobs_outbox`) toutes les
 *    `WORKER_OUTBOX_TICK_SECONDS`, en plus du tick fournisseur : un job
 *    `fournisseur.sync` posé par le web est repris en quelques secondes,
 *    jamais perdu au redémarrage (bail repris au passage suivant).
 *
 * Le garde-fou `PROCESSUS_ROLE=worker` est vérifié AVANT tout branchement :
 * lancer ce script sans le rôle est une erreur de déploiement, pas un mode
 * dégradé silencieux. Arrêt propre sur SIGTERM/SIGINT : les timers sont
 * coupés, les cycles en cours se terminent, le bail expire et le job est
 * repris par l'instance suivante.
 *
 * Lancement local (hors Docker) :
 *   PROCESSUS_ROLE=worker npm run worker -- --once   # un seul drainage, puis sortie
 *   PROCESSUS_ROLE=worker npm run worker             # boucle de fond
 */

import { env } from "../src/lib/env";
import { logErreur, logInfo } from "../src/lib/logger";
import { brancherContexteJournal, executerCyclePlanifie } from "../src/lib/server/contexte-requete";
import { brancherHandlersOutbox } from "../src/lib/server/handlers-outbox";
import { drainerJobsOutbox } from "../src/lib/server/outbox-jobs";
import { demarrerPlanificateurFournisseurs } from "../src/lib/server/fournisseur-scheduler";
import { demarrerPlanificateurIcs } from "../src/lib/server/ics-scheduler";
import { brancherPersistanceJournaux } from "../src/lib/server/journaux";
import { demarrerPlanificateurExploitation } from "../src/lib/server/planificateur-exploitation";

const uneSeuleFois = process.argv.includes("--once");

if (env.PROCESSUS_ROLE !== "worker") {
  console.error(
    "worker: PROCESSUS_ROLE doit valoir « worker » (compose.prod.yml le pose ; en local : PROCESSUS_ROLE=worker npm run worker).",
  );
  process.exit(2);
}

// Même branchement que `hooks.server.ts` (FR-016/FR-021) : sans lui, les
// lignes du worker ne seraient ni persistées ni corrélées.
brancherPersistanceJournaux();
brancherContexteJournal();
brancherHandlersOutbox();

let timer: NodeJS.Timeout | null = null;
let arret = false;
let enCours = false;

async function drainerUneFois(): Promise<void> {
  if (enCours) return;
  enCours = true;
  try {
    await executerCyclePlanifie("jobs-outbox", async () => {
      const jobs = await drainerJobsOutbox({ limite: 20 });
      if (jobs.reclames > 0) {
        logInfo("worker.outbox.drain", { ...jobs });
      }
    });
  } catch (erreur) {
    logErreur("worker.outbox.drain", erreur);
  } finally {
    enCours = false;
  }
}

function arreter(signal: string): void {
  if (arret) return;
  arret = true;
  logInfo("worker.arret", { signal });
  if (timer) clearTimeout(timer);
  // Les planificateurs coupent leurs propres timers ; le processus se termine
  // quand la boucle d'événements est vide (cycles en cours finis).
  process.exit(0);
}

process.once("SIGTERM", () => arreter("SIGTERM"));
process.once("SIGINT", () => arreter("SIGINT"));

if (uneSeuleFois) {
  await drainerUneFois();
  logInfo("worker.once.termine", {});
  process.exit(0);
}

demarrerPlanificateurIcs();
demarrerPlanificateurFournisseurs();
demarrerPlanificateurExploitation();

logInfo("worker.demarre", {
  tickOutboxSecondes: env.WORKER_OUTBOX_TICK_SECONDS,
});

// Garde le processus vivant même si tous les timers métier sont `unref()` :
// les planificateurs ne doivent pas laisser Node sortir faute de référence.
const keepalive = setInterval(() => undefined, 60_000);
keepalive.unref();

const boucle = async () => {
  if (arret) return;
  await drainerUneFois();
  if (!arret) {
    timer = setTimeout(boucle, env.WORKER_OUTBOX_TICK_SECONDS * 1_000);
    timer.unref?.();
  }
};
timer = setTimeout(boucle, 1_000);
timer.unref?.();
