import {
  lireEtatMaintenance,
  type EtatMaintenance,
  MAINTENANCE_DESACTIVEE,
} from "@/domain/maintenance";
import { DrizzleParametresSiteRepository } from "@/infrastructure/db/repositories/parametres-site-repository";
import { logErreur } from "@/lib/logger";

/**
 * FR-017 (spec 006) — lecture du mode maintenance global.
 *
 * L'état vit dans `parametres_site` (clé `maintenance`) : bascule sans
 * redéploiement.
 *
 * Pas de cache : une bascule doit valoir pour la requête suivante, et
 * l'invalidation d'un cache mémoire dépend de l'instance de module qui l'a
 * posé. En développement comme derrière plusieurs processus, la bascule et la
 * lecture suivante peuvent tomber sur deux instances différentes : le site
 * restait alors suspendu (ou ouvert) jusqu'à expiration, en contradiction avec
 * ce que la supervision venait d'annoncer. Une lecture par clé primaire sur
 * une ligne unique coûte moins que ce mensonge.
 *
 * En cas d'erreur base, on laisse passer (mode désactivé) : fabriquer une
 * suspension sur une panne transitoire serait pire que le risque inverse.
 */
export const CLE_PARAMETRE_MAINTENANCE = "maintenance";

const depots = new DrizzleParametresSiteRepository();

export async function lireMaintenance(): Promise<EtatMaintenance> {
  try {
    const brut = await depots.lire(CLE_PARAMETRE_MAINTENANCE);
    return lireEtatMaintenance(brut);
  } catch (error) {
    logErreur("maintenance.lecture", error);
    return MAINTENANCE_DESACTIVEE;
  }
}
