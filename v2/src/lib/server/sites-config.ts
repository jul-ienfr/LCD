/**
 * Résolution de la box d'un site — spec 007, FR-017.
 *
 * Ordre : la table `lcd_sites` d'abord, puis `BOX_RUNTIME_CONFIG` en repli
 * transitoire. Le jour où aucun site n'est déclaré, le comportement existant
 * de V2 est strictement conservé.
 *
 * Aucun jeton n'est retourné ici : l'adapter `RuntimeBox` lit le sien. Ce
 * module ne sert qu'à savoir si une box est déclarée et joignable.
 */

import { and, eq } from "drizzle-orm";
import { env } from "@/lib/env";
import { withTenant } from "@/infrastructure/db/client";
import { logements } from "@/infrastructure/db/schema";
import { creerRuntimeBox } from "@/infrastructure/adapters/runtime-box-http";
import { DrizzlePortesRepository } from "@/infrastructure/db/repositories/portes-repository";
import type { EtatBox } from "@/application/ports/runtime-box";
import type { Site } from "@/domain/portes/porte";

export interface BoxResolue {
  boxId: string;
  source: "table" | "environnement";
  site: Site | null;
}

/** `BOX_RUNTIME_CONFIG` est un JSON `{boxId: {baseUrl, token, …}}`. */
function boxesEnvironnement(): Record<string, unknown> {
  const brut = env.BOX_RUNTIME_CONFIG;
  if (!brut?.trim()) return {};
  try {
    const valeur = JSON.parse(brut) as unknown;
    return typeof valeur === "object" && valeur !== null
      ? (valeur as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

export async function resoudreBox(
  tenantId: string,
  boxId: string,
): Promise<BoxResolue | null> {
  const site = await new DrizzlePortesRepository().trouverSiteParBox(
    tenantId,
    boxId,
  );
  if (site) return { boxId: site.boxId, source: "table", site };

  const envBoxes = boxesEnvironnement();
  if (boxId in envBoxes) {
    return { boxId, source: "environnement", site: null };
  }
  return null;
}

/**
 * Box d'un logement, via son site (spec 008).
 *
 * `resoudreBox` prend un `boxId` : un appelant qui n'a que le logement ne peut
 * pas l'utiliser seul. Sans site rattaché, il n'y a pas de box — un logement
 * non rattaché ne doit pas atterrir silencieusement sur la box d'un autre.
 *
 * `lcd_sites` est filtré par le tenant, comme tout le reste : deviner un
 * `site_id` d'un autre tenant ne résout rien.
 */
export async function resoudreBoxDuLogement(
  tenantId: string,
  logementId: string,
): Promise<BoxResolue | null> {
  const siteId = await withTenant(tenantId, async (tx) => {
    const [ligne] = await tx
      .select({ siteId: logements.siteId })
      .from(logements)
      .where(and(eq(logements.tenantId, tenantId), eq(logements.id, logementId)))
      .limit(1);
    return ligne?.siteId ?? null;
  });
  if (!siteId) return null;

  const site = await new DrizzlePortesRepository().trouverSite(tenantId, siteId);
  if (!site) return null;
  return (await resoudreBox(tenantId, site.boxId)) ?? null;
}

/** État d'une box, sans jamais exposer son jeton. */
export async function etatBox(boxId: string): Promise<EtatBox> {
  try {
    const box = creerRuntimeBox(env.BOX_RUNTIME_CONFIG);
    return await box.etat(boxId);
  } catch {
    // Configuration absente ou invalide : hors ligne, jamais une erreur 500.
    return { boxId, enLigne: false, derniereVue: null };
  }
}
