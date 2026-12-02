/**
 * Journal d'audit des ouvertures de porte — spec 007.
 *
 * Une ligne `audit_logs` par demande, y compris refus et échec (FR-012).
 * Aucun jeton, aucune URL complète, aucun entity_id : `cible` porte le code de
 * la porte, `ref` le code du logement.
 */

import { withTenant } from "@/infrastructure/db/client";
import { auditLogs } from "@/infrastructure/db/schema";
import type { JournalOuverture } from "@/application/services/ouvrir-porte";

export class JournalOuvertureDrizzle implements JournalOuverture {
  async ecrire(entree: Parameters<JournalOuverture["ecrire"]>[0]): Promise<void> {
    await withTenant(entree.tenantId, (tx) =>
      tx.insert(auditLogs).values({
        tenantId: entree.tenantId,
        qui: entree.acteur || "inconnu",
        action: "porte.ouverture",
        cible: entree.porteCode,
        ref: entree.logementCode,
        payload: {
          outcome: entree.outcome,
          reason: entree.reason,
          source: entree.source,
          boxId: entree.boxId,
          dureeMs: entree.dureeMs,
        },
      }),
    );
  }
}

/** Journal en mémoire pour les tests. */
export class JournalOuvertureMemoire implements JournalOuverture {
  readonly entrees: Array<Parameters<JournalOuverture["ecrire"]>[0]> = [];

  async ecrire(entree: Parameters<JournalOuverture["ecrire"]>[0]): Promise<void> {
    this.entrees.push(entree);
  }
}
