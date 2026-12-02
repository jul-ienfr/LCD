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

import { env } from "@/lib/env";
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
