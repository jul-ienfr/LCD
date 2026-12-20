/**
 * Cache mémoire borné pour les agrégats de statistiques.
 *
 * Les écrans de pilotage sont en lecture seule et tolèrent quelques secondes
 * de retard ; les lectures les plus coûteuses (suivi first-party, API v1) sont
 * donc mémorisées par tenant et par période. Le cache est volontairement
 * local au processus : pas de Redis, pas d'invalidation distribuée, et une
 * taille maximale pour ne jamais retenir tout l'historique.
 */

interface EntreeCache {
  valeur: unknown;
  expireLe: number;
}

const TAILLE_MAX = 200;
const cache = new Map<string, EntreeCache>();

/** Lit une valeur en cache ou la calcule, avec expiration par TTL. */
export async function memoiserStatistiques<T>(
  cle: string,
  ttlMs: number,
  calcul: () => Promise<T>,
  maintenant: number = Date.now(),
): Promise<T> {
  const entree = cache.get(cle);
  if (entree && entree.expireLe > maintenant) {
    return entree.valeur as T;
  }
  const valeur = await calcul();
  if (cache.size >= TAILLE_MAX) {
    const plusAncienne = cache.keys().next().value;
    if (plusAncienne !== undefined) cache.delete(plusAncienne);
  }
  cache.set(cle, { valeur, expireLe: maintenant + ttlMs });
  return valeur;
}

/** Vide le cache (tests, changement de configuration). */
export function viderCacheStatistiques(): void {
  cache.clear();
}
