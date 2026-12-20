/**
 * Rafraîchissement d'affichage des états HA (spec 008, T027 / T029).
 *
 * Les écrans lisent d'abord le dernier état connu en base (repoussé par le
 * webhook). Ce module ajoute une lecture directe de la box, au plus une fois
 * par logement toutes les 30 s, pour que le geste fait sur le mur apparaisse
 * même si son événement s'est perdu.
 *
 * Toute panne est absorbée : en cas de box muette, les écrans gardent la
 * valeur en base et son âge. On ne fabrique jamais un état.
 */

import { creerPortHa } from "@/infrastructure/adapters/ha-box";
import { env } from "@/lib/env";
import { lireEtatsParBox } from "@/lib/server/etats-ha-groupes";
import { creerPortHaSelonSites } from "@/lib/server/port-ha-sites";

export async function etatsFraisPourLogement(input: {
  tenantId: string;
  logementId: string;
  boxId: string;
  cibles: readonly string[];
  maintenantMs?: number;
}): Promise<Record<string, unknown> | null> {
  if (input.cibles.length === 0) return null;
  try {
    return (
      (
        await lireEtatsParBox({
          tenantId: input.tenantId,
          box: creerPortHaSelonSites({
            tenantId: input.tenantId,
            logementId: input.logementId,
            acteur: "systeme",
            direct: creerPortHa(env.BOX_RUNTIME_CONFIG),
            // Une lecture d'affichage ne doit pas retenir un écran : au-delà,
            // on garde la dernière valeur connue en base. L'agent long-poll
            // répond en général en moins d'une seconde.
            timeoutMs: 3_000,
          }),
          groupes: [
            {
              logementId: input.logementId,
              boxId: input.boxId,
              cibles: input.cibles,
            },
          ],
          ...(input.maintenantMs !== undefined
            ? { maintenantMs: input.maintenantMs }
            : {}),
        })
      ).etats.get(input.logementId) ?? null
    );
  } catch {
    return null;
  }
}

/** Remplace les valeurs par les états frais, sans changer les lignes. */
export function fusionnerEtatsFrais<
  T extends { cible: string; valeur: unknown; constateLe?: string },
>(
  lignes: readonly T[],
  frais: Record<string, unknown> | null,
  constateLe?: string,
): T[] {
  if (!frais) return [...lignes];
  return lignes.map((ligne) =>
    Object.prototype.hasOwnProperty.call(frais, ligne.cible)
      ? {
          ...ligne,
          valeur: frais[ligne.cible],
          ...(constateLe !== undefined ? { constateLe } : {}),
        }
      : ligne,
  );
}
