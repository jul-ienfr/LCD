/**
 * Composition des handlers de la file de jobs durable (spec 011, T033).
 *
 * `outbox-jobs.ts` ne connaît que le registre : il n'importe plus le handler
 * fournisseur. Ce module branche le handler statiquement, une seule fois par
 * processus, le dernier appel gagnant restant l'enregistrement de test.
 *
 * Le traitement des demandes vit dans le module feuille
 * `fournisseur-demandes.ts` (spec 011, T033) : ce module ne réimporte jamais
 * le debounce `fournisseur-outbox.ts`, donc aucun cycle d'imports au
 * chargement (Archify `coupling/import-cycle`).
 */

import { traiterDemandesSync } from "./fournisseur-demandes";
import { executerCycleFournisseurs } from "./fournisseur-sync";
import { enregistrerHandlerJob } from "./outbox-jobs";

let branche = false;

export function brancherHandlersOutbox(): void {
  if (branche) return;
  branche = true;

  // Debounce de synchronisation fournisseur : la demande durable vit dans
  // `demandes_sync` (révision), ce job n'est que le déclencheur rejouable.
  enregistrerHandlerJob("fournisseur.sync", async (payload): Promise<{
    compteurs?: Record<string, number>;
  } | void> => {
    const tenantId =
      typeof payload.tenantId === "string" ? payload.tenantId : "";
    const logementId =
      typeof payload.logementId === "string" ? payload.logementId : "";
    if (!tenantId || !logementId) {
      throw new Error(
        "payload fournisseur.sync incomplet (tenantId, logementId).",
      );
    }
    const demandes = await traiterDemandesSync({ tenantId, logementId });
    if (demandes.echecs > 0) {
      throw new Error(
        `${demandes.echecs} échec(s) de synchronisation fournisseur.`,
      );
    }
    // Même repli que l'ancienne minuterie : si la demande n'a rien produit
    // (verrou owner tenu, déjà traitée), un cycle ciblé reste déclenché.
    if (
      !demandes.ignoree &&
      demandes.ownerDisponible &&
      demandes.total === 0
    ) {
      const cycle = await executerCycleFournisseurs({
        tenantId,
        logementId,
      });
      if (cycle.erreurs > 0) {
        throw new Error(`${cycle.erreurs} erreur(s) du cycle fournisseur.`);
      }
      return { compteurs: { total: cycle.total } };
    }
    return {
      compteurs: {
        total: demandes.total,
        reussies: demandes.reussies,
      },
    };
  });
}
