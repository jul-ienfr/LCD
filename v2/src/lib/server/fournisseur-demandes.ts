/**
 * Traitement des demandes de synchronisation fournisseur (spec 011, T033).
 *
 * Module feuille : il ne connaît ni la file de jobs durable ni le
 * remplacement du debounce. `handlers-outbox.ts` l'appelle pour le job
 * `fournisseur.sync` ; `fournisseur-outbox.ts` réexporte cette fonction pour
 * compatibilité historique (cron HTTP, planification, supervision).
 *
 * Le cycle `fournisseur-outbox` <-> `handlers-outbox` disparaît :
 * - `fournisseur-outbox.ts` porte le debounce (écriture `demandes_sync` +
 *   job `fournisseur.sync`) et branche les handlers au démarrage du timer ;
 * - `handlers-outbox.ts` importe ce module feuille et le registre
 *   `outbox-jobs.ts`, jamais `fournisseur-outbox.ts`.
 */

import { TraiterDemandesSync } from "@/application/use-cases/traiter-demandes-sync";
import { DrizzleDemandeSyncRepository } from "@/infrastructure/db/repositories/demande-sync-repository";
import { logErreur, logInfo } from "@/lib/logger";
import { executerCycleFournisseurs } from "./fournisseur-sync";

export async function traiterDemandesSync(
  options: {
    tenantId?: string;
    logementId?: string;
    limite?: number;
  } = {},
) {
  const traiteur = new TraiterDemandesSync(
    new DrizzleDemandeSyncRepository(),
    async (cible) => {
      const resultat = await executerCycleFournisseurs(cible);
      return {
        total: resultat.total,
        erreurs: resultat.erreurs,
        verrouille: resultat.verrouille,
        ownerDisponible: resultat.ownerDisponible,
        details: resultat.details.map((detail) => ({
          statut: detail.statut,
          message: detail.message,
        })),
      };
    },
  );
  try {
    const resultat = await traiteur.executer(options);
    if (resultat.total > 0) {
      logInfo("fournisseur.demandes.traitees", { ...resultat });
    }
    return resultat;
  } catch (erreur) {
    logErreur("fournisseur.demandes.traitement", erreur);
    return {
      total: 0,
      reussies: 0,
      echecs: 1,
      ownerDisponible: true,
      ignoree: false,
    };
  }
}
