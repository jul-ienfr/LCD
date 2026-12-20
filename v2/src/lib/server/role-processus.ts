/**
 * Rôle du processus (spec 011, T020-T022).
 *
 * Un même binaire sert deux rôles via `PROCESSUS_ROLE` :
 *  - `web` (défaut historique) : pages + planificateurs in-process + cron
 *    HTTP. C'est le monolithe actuel, inchangé hors mode worker ;
 *  - `worker` : conteneur de fond séparé (`scripts/worker.ts`), sans port
 *    public. Il porte les planificateurs, la file durable et la synchro
 *    fournisseur.
 *
 * Règle de déclenchement unique (FR-005) : quand `WORKER_ACTIF=true`, le web
 * arrête ses planificateurs migrés et ses routes cron migrées répondent 503 —
 * un cran HTTP ou le worker, jamais deux. Tant que le worker n'est pas
 * déployé, le web garde tout son comportement historique : la bascule ne
 * coupe jamais un déclencheur sans relais. Le verrou à bail de la file
 * durable reste la garantie d'exécution unique entre instances.
 */

import { env } from "@/lib/env";

/** Tâches déjà portées par le conteneur worker (cron HTTP désactivé en mode web). */
export const TACHES_MIGREES_WORKER = [
  "sync-ota",
  "sync-fournisseurs",
  "reconcile-fournisseurs",
  "jobs-outbox",
  "verifier-taches",
] as const;

export type TacheMigreeWorker = (typeof TACHES_MIGREES_WORKER)[number];

/** Vrai quand ce processus est le conteneur de fond dédié. */
export function processusWorker(): boolean {
  return env.PROCESSUS_ROLE === "worker";
}

/**
 * Vrai quand le worker est déployé et doit être le seul déclencheur des
 * tâches migrées. En mode monolithe (`WORKER_ACTIF` faux), le web garde ses
 * planificateurs et ses routes cron : aucun déclencheur n'est coupé sans
 * relais.
 */
export function workerActif(): boolean {
  return processusWorker() || env.WORKER_ACTIF;
}

/** Vrai quand, côté web avec worker déployé, la tâche doit être refusée en HTTP. */
export function tacheMigreeAuWorker(nom: string): boolean {
  return (
    env.PROCESSUS_ROLE === "web" &&
    env.WORKER_ACTIF &&
    (TACHES_MIGREES_WORKER as readonly string[]).includes(nom)
  );
}

/**
 * Réponse 503 d'une route cron migrée côté web quand le worker est déployé :
 * le worker est le seul déclencheur. Le handler route répond avant tout
 * effet de bord et le journal d'exécution ne reçoit aucune ligne (absence
 * visible, comme un secret invalide — voir `cron-journal.ts`).
 */
export function reponseTacheMigree(nom: string): Response | null {
  if (!tacheMigreeAuWorker(nom)) return null;
  return new Response(
    JSON.stringify({
      ok: false,
      erreur:
        "Tâche migrée vers le worker dédié : déclenchement HTTP désactivé (spec 011, FR-005).",
      tache: nom,
    }),
    {
      status: 503,
      headers: {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      },
    },
  );
}
