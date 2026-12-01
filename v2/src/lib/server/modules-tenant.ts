/**
 * Modules par espace, côté serveur (spec 006, SC-011).
 *
 * Lit `tenants.flags` pour l'espace et applique la décision pure de
 * `@/domain/modules-tenant` : un chemin rattaché à un module désactivé répond
 * 403 (API) ou redirige vers le tableau de bord avec un motif (page), sauf
 * chemins toujours ouverts et sauf super-admin.
 *
 * **Pas de cache.** Un cache de 30 s (comme `lecture-seule`) a été essayé puis
 * retiré : il rendait faux le « au prochain chargement » annoncé au super-admin,
 * pendant jusqu'à 30 s après l'enregistrement, et son invalidation dépendait de
 * l'instance de module qui avait servi la lecture. La lecture est une sélection
 * par clé primaire sur une seule colonne jsonb : la même requête que le reste
 * de chaque page, sans risque de servir un état périmé.
 *
 * En cas d'erreur base, on renvoie `null` : aucun module n'est fermé sur une
 * panne transitoire — fermer un espace par accident serait pire que laisser
 * passer une page.
 */
import { eq } from "drizzle-orm";
import { withTenant } from "@/infrastructure/db/client";
import { tenants } from "@/infrastructure/db/schema";
import {
  moduleFerme,
  type FlagTenant,
  type FlagsTenant,
} from "@/domain/modules-tenant";
import { logErreur } from "@/lib/logger";

/** Flags de l'espace, ou `null` si aucun n'a été écrit. */
export async function flagsTenant(
  tenantId: string,
): Promise<FlagsTenant | null> {
  if (!tenantId) return null;
  try {
    const [row] = await withTenant(tenantId, (tx) =>
      tx
        .select({ flags: tenants.flags })
        .from(tenants)
        .where(eq(tenants.id, tenantId))
        .limit(1),
    );
    return (row?.flags ?? null) as FlagsTenant | null;
  } catch (erreur) {
    logErreur("modules-tenant.lecture", erreur, { tenantId });
    return null;
  }
}

/**
 * Le module est-il fermé pour cet espace ? Raccourci pour les routes qui ont
 * déjà résolu le tenant par slug et n'ont pas de session (site public,
 * réservation, widget, API à clé). Une panne de lecture laisse ouvert.
 */
export async function moduleFermePour(
  tenantId: string,
  module: FlagTenant,
): Promise<boolean> {
  return moduleFerme(await flagsTenant(tenantId), module);
}
