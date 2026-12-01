/**
 * Cadences des tâches planifiées, modifiables sans redéploiement (FR-014).
 *
 * La cadence nominale reste déclarée dans le référentiel (`registre-taches.ts`,
 * FR-001). Une valeur enregistrée dans `parametres_site` la remplace : le
 * contrôle d'absence (FR-002) et la vue supervision suivent alors la nouvelle
 * cadence, sans redémarrer l'application.
 *
 * Cache mémoire de 60 s, comme les seuils d'alerte : un changement est visible
 * en moins d'une minute. Une valeur hors bornes ou illisible retombe sur la
 * cadence du référentiel, jamais sur zéro (une cadence nulle rendrait toute
 * absence « normale »).
 */

import { DrizzleParametresSiteRepository } from "@/infrastructure/db/repositories/parametres-site-repository";
import { logErreur } from "@/lib/logger";
import { TACHES_PLANIFIEES, tacheParNom } from "./registre-taches";

const TTL_MS = 60_000;

/** Bornes d'une cadence saisissable : 1 minute à 30 jours. */
export const CADENCE_MIN_MINUTES = 1;
export const CADENCE_MAX_MINUTES = 30 * 24 * 60;

export function cleCadence(nom: string): string {
  return `tache.cadence.${nom}`;
}

let cache: { valeurs: Record<string, number>; expire: number } | null = null;

function borner(minutes: number): number {
  return Math.max(
    CADENCE_MIN_MINUTES,
    Math.min(CADENCE_MAX_MINUTES, Math.round(minutes)),
  );
}

function defauts(): Record<string, number> {
  return Object.fromEntries(
    TACHES_PLANIFIEES.map((tache) => [tache.nom, tache.cadenceMinutes]),
  );
}

/** Cadences effectives de toutes les tâches déclarées. */
export async function lireCadencesTaches(): Promise<Record<string, number>> {
  const maintenant = Date.now();
  if (cache && cache.expire > maintenant) return cache.valeurs;

  const valeurs = defauts();
  try {
    const repo = new DrizzleParametresSiteRepository();
    const lues = await Promise.all(
      TACHES_PLANIFIEES.map(async (tache) => {
        const brut = await repo.lire(cleCadence(tache.nom));
        // Une valeur vide est l'effacement de la personnalisation.
        if (brut === null || brut.trim() === "") return null;
        const n = Number(brut);
        return Number.isFinite(n) ? borner(n) : null;
      }),
    );
    TACHES_PLANIFIEES.forEach((tache, index) => {
      const valeur = lues[index];
      if (valeur !== null && valeur !== undefined) valeurs[tache.nom] = valeur;
    });
    cache = { valeurs, expire: maintenant + TTL_MS };
    return valeurs;
  } catch (erreur) {
    // Base injoignable : le référentiel reste la vérité, la tâche continue.
    logErreur("cadences-taches.lecture", erreur);
    return valeurs;
  }
}

/** Cadence effective d'une tâche, ou `null` si le nom est inconnu. */
export async function lireCadenceTache(nom: string): Promise<number | null> {
  if (!tacheParNom(nom)) return null;
  const cadences = await lireCadencesTaches();
  return cadences[nom] ?? tacheParNom(nom)!.cadenceMinutes;
}

export function invaliderCacheCadences(): void {
  cache = null;
}

/**
 * Enregistre une cadence. `null` efface la personnalisation et revient à la
 * cadence du référentiel. Lève une erreur si la tâche n'est pas déclarée.
 */
export async function ecrireCadenceTache(
  nom: string,
  minutes: number | null,
): Promise<number> {
  const tache = tacheParNom(nom);
  if (!tache) throw new Error(`Tâche inconnue : ${nom}`);
  const repo = new DrizzleParametresSiteRepository();
  if (minutes === null) {
    await repo.ecrire(cleCadence(nom), "");
    cache = null;
    return tache.cadenceMinutes;
  }
  if (!Number.isFinite(minutes)) {
    throw new Error("Cadence invalide");
  }
  const valeur = borner(minutes);
  await repo.ecrire(cleCadence(nom), String(valeur));
  cache = null;
  return valeur;
}

/**
 * Écrit plusieurs cadences d'un coup (`{ "sync-ota": 10, ... }`) et renvoie
 * les cadences effectives après écriture.
 */
export async function ecrireCadencesTaches(
  patch: Record<string, number | null>,
): Promise<Record<string, number>> {
  for (const [nom, minutes] of Object.entries(patch)) {
    await ecrireCadenceTache(nom, minutes);
  }
  return lireCadencesTaches();
}
