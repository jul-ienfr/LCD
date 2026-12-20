/**
 * Lecture groupée des états HA (spec 008, T029 / FR-026).
 *
 * Le piège évité : un écran qui affiche 150 logements ne doit pas produire
 * 150 appels. Une box peut servir plusieurs logements ; on interroge donc
 * **une fois par box**, avec l'union des cibles, puis on découpe la réponse
 * par logement.
 *
 * Le cache de 30 s (T027) est consulté AVANT le réseau, par logement : un
 * logement frais ne force pas une lecture, même si un voisin de la même box
 * est périmé. La fenêtre du séjour ne passe jamais par ce module.
 */

import type { PortHa } from "@/application/services/commander-ha";
import { CacheEtatsHa, cacheEtatsHa } from "@/domain/ha/cache-etats";

export interface GroupeEtats {
  logementId: string;
  boxId: string;
  cibles: readonly string[];
}

export interface ResultatLecturesEtats {
  /** États par logement ; un logement absent n'a pas pu être lu. */
  etats: Map<string, Record<string, unknown>>;
  /** Nombre d'appels réellement partis vers une box. */
  lecturesBox: number;
  /** Nombre de logements servis par le cache, sans réseau. */
  lecturesCache: number;
}

export async function lireEtatsParBox(input: {
  tenantId: string;
  box: PortHa;
  groupes: readonly GroupeEtats[];
  cache?: CacheEtatsHa;
  maintenantMs?: number;
}): Promise<ResultatLecturesEtats> {
  const cache = input.cache ?? cacheEtatsHa;
  const maintenant = input.maintenantMs ?? Date.now();
  const etats = new Map<string, Record<string, unknown>>();
  let lecturesCache = 0;

  const parBox = new Map<string, GroupeEtats[]>();
  for (const groupe of input.groupes) {
    if (groupe.cibles.length === 0) continue;
    const enCache = cache.lire(input.tenantId, groupe.logementId, maintenant);
    if (enCache) {
      etats.set(groupe.logementId, enCache);
      lecturesCache += 1;
      continue;
    }
    const lot = parBox.get(groupe.boxId) ?? [];
    lot.push(groupe);
    parBox.set(groupe.boxId, lot);
  }

  let lecturesBox = 0;
  for (const [boxId, groupes] of parBox) {
    // Une seule requête par box : c'est le gain réel quand plusieurs
    // logements partagent le même Home Assistant.
    const cibles = [...new Set(groupes.flatMap((g) => [...g.cibles]))];
    lecturesBox += 1;

    let reponse: Record<string, unknown>;
    try {
      reponse = await input.box.lire(boxId, cibles);
    } catch {
      // Box muette : on ne fabrique pas d'état. L'appelant garde le dernier
      // état connu en base, avec son âge.
      continue;
    }

    for (const groupe of groupes) {
      const partiel: Record<string, unknown> = {};
      let trouvailles = 0;
      for (const cible of groupe.cibles) {
        if (Object.prototype.hasOwnProperty.call(reponse, cible)) {
          partiel[cible] = reponse[cible];
          trouvailles += 1;
        }
      }
      if (trouvailles === 0) continue;
      cache.ecrire(input.tenantId, groupe.logementId, partiel, maintenant);
      etats.set(groupe.logementId, partiel);
    }
  }

  return { etats, lecturesBox, lecturesCache };
}
