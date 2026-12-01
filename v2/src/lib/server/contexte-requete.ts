/**
 * Contexte ambiant de requête (spec 006, FR-021).
 *
 * L'identifiant de requête était posé sur l'en-tête HTTP et la page d'erreur,
 * mais chaque ligne de journal écrite plus loin dans la pile devait le
 * répéter à la main — et les crons n'en avaient aucun. `AsyncLocalStorage`
 * transporte le contexte à travers toute la chaîne asynchrone d'une requête :
 * `logInfo`/`logErreur` (donc les lignes persistées de `journaux_applicatifs`,
 * FR-016) et le journal d'exécution des tâches (FR-001) le retrouvent sans
 * paramètre supplémentaire.
 *
 * Le module est serveur uniquement (`node:async_hooks`) ; le logger reste
 * isomorphe, c'est `brancherContexteJournal()` qui fait le lien au démarrage.
 */

import { AsyncLocalStorage } from "node:async_hooks";
import { configurerContexteJournal } from "@/lib/logger";

export interface ContexteRequete {
  /** Identifiant corrélé : en-tête `x-request-id`, logs, page d'erreur. */
  requestId: string;
  chemin?: string;
  methode?: string;
  tenantId?: string;
  /** Identifiant de l'acteur quand il est connu (session, clé d'API). */
  acteur?: string;
  [cle: string]: unknown;
}

const stockage = new AsyncLocalStorage<ContexteRequete>();

/**
 * Exécute `fn` (sync ou async) avec `contexte` attaché à toute la pile
 * asynchrone qu'elle déclenche. Le retour de `fn` est rendu tel quel.
 */
export function executerAvecContexte<T>(
  contexte: ContexteRequete,
  fn: () => T,
): T {
  return stockage.run(contexte, fn);
}

/** Contexte de la requête en cours ; `undefined` hors requête (script, test). */
export function contexteCourant(): ContexteRequete | undefined {
  return stockage.getStore();
}

/** Identifiant de requête courant ; `null` hors requête. */
export function requestIdCourant(): string | null {
  return stockage.getStore()?.requestId ?? null;
}

/**
 * Complète le contexte en cours : la session n'est connue qu'après le
 * chargement d'authentification, donc le tenant et l'acteur arrivent en
 * cours de `handle`. Sans requête en cours, l'appel ne fait rien.
 */
export function enrichirContexte(patch: Partial<ContexteRequete>): void {
  const contexte = stockage.getStore();
  if (!contexte) return;
  for (const [cle, valeur] of Object.entries(patch)) {
    if (valeur !== undefined) contexte[cle] = valeur;
  }
}

/**
 * Branche le contexte sur le logger (FR-021). Appelé une fois par
 * `hooks.server.ts` au démarrage ; idempotent.
 */
export function brancherContexteJournal(): void {
  configurerContexteJournal(contexteCourant);
}

/**
 * Exécute un cycle déclenché par le planificateur in-process avec son propre
 * identifiant de trace (FR-021) : ces cycles n'ont pas de requête HTTP
 * d'origine, mais leurs lignes de journal doivent rester corrélables entre
 * elles. Un identifiant par tick, jamais réutilisé.
 */
export function executerCyclePlanifie<T>(
  nom: string,
  fn: () => Promise<T>,
): Promise<T> {
  const tick = Date.now().toString(36);
  return executerAvecContexte(
    {
      requestId: `planif-${nom}-${tick}`,
      chemin: `/planificateur/${nom}`,
      methode: "SCHEDULE",
      declencheur: "planificateur",
    },
    fn,
  );
}
