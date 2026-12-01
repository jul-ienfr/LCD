/**
 * Modules par espace, côté serveur (spec 006, SC-011).
 *
 * Lit `tenants.flags` pour l'espace de la session et applique la décision pure
 * de `@/domain/modules-tenant` dans le hook : un chemin rattaché à un module
 * désactivé répond 403 (API) ou redirige vers le tableau de bord avec un motif
 * (page), sauf chemins toujours ouverts et sauf super-admin.
 *
 * Cache de 30 s par espace, comme `lecture-seule` : l'effet d'un changement
 * reste immédiat à l'échelle d'une page, sans relire la base à chaque requête.
 * `ecrireFlags` invalide le cache pour que le changement soit visible au
 * prochain chargement, sans attendre l'expiration.
 */
import { eq } from "drizzle-orm";
import { withTenant } from "@/infrastructure/db/client";
import { tenants } from "@/infrastructure/db/schema";
import type { FlagsTenant } from "@/domain/modules-tenant";
import { logErreur } from "@/lib/logger";

const DUREE_CACHE_MS = 30_000;
const cache = new Map<string, { valeur: FlagsTenant | null; expire: number }>();

/** Vide le cache (tests, enregistrement des modules). */
export function viderCacheFlagsTenant(): void {
  cache.clear();
}

/**
 * Flags de l'espace, ou `null` si aucun n'a été écrit. En cas d'erreur base,
 * on renvoie `null` : aucun module n'est fermé sur une panne transitoire —
 * fermer un espace par accident serait pire que laisser passer une page.
 */
export async function flagsTenant(
  tenantId: string,
): Promise<FlagsTenant | null> {
  if (!tenantId) return null;
  const maintenant = Date.now();
  const enCache = cache.get(tenantId);
  if (enCache && enCache.expire > maintenant) return enCache.valeur;

  try {
    const [row] = await withTenant(tenantId, (tx) =>
      tx
        .select({ flags: tenants.flags })
        .from(tenants)
        .where(eq(tenants.id, tenantId))
        .limit(1),
    );
    const valeur = (row?.flags ?? null) as FlagsTenant | null;
    cache.set(tenantId, { valeur, expire: maintenant + DUREE_CACHE_MS });
    return valeur;
  } catch (erreur) {
    logErreur("modules-tenant.lecture", erreur, { tenantId });
    return null;
  }
}
