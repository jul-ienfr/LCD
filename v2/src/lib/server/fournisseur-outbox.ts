import { QueueOutbox } from "@/infrastructure/adapters/queue-outbox";
import { DrizzleDemandeSyncRepository } from "@/infrastructure/db/repositories/demande-sync-repository";
import { logErreur } from "@/lib/logger";
import { brancherHandlersOutbox } from "./handlers-outbox";
import { drainerJobsOutbox } from "./outbox-jobs";

// Compatibilité historique (spec 011, T033) : le traitement des demandes vit
// dans le module feuille `fournisseur-demandes.ts`, les points d'entrée
// existants (cron HTTP, planificateur, supervision) continuent d'importer
// `traiterDemandesSync` depuis ici.
export { traiterDemandesSync } from "./fournisseur-demandes";

/**
 * Debounce durable (FR-025). La demande est écrite dans `demandes_sync`
 * (source de vérité, révisée) et un job idempotent est posé dans
 * `jobs_outbox`. La minuterie ne fait qu'avancer la latence : si le processus
 * redémarre, le job reste dû et le planificateur ou le cron le reprend.
 */
const queue = new QueueOutbox();

export function planifierSyncFournisseur(
  tenantId: string,
  logementId: string,
  delaiMs = 1_500,
): void {
  const delai = Math.max(0, delaiMs);
  void new DrizzleDemandeSyncRepository()
    .enregistrer(tenantId, logementId)
    .then(() =>
      queue.enqueue(
        "fournisseur.sync",
        { tenantId, logementId },
        {
          idempotencyKey: `fournisseur.sync:${tenantId}:${logementId}`,
          runAt: new Date(Date.now() + delai),
        },
      ),
    )
    .then(() => {
      const timer = setTimeout(() => {
        brancherHandlersOutbox();
        void drainerJobsOutbox({ limite: 5 }).catch((erreur) => {
          logErreur("fournisseur.outbox.drain", erreur);
        });
      }, delai + 50);
      timer.unref?.();
    })
    .catch((erreur) => {
      logErreur("fournisseur.demande.enregistrement", erreur);
    });
}
