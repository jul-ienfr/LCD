import { describe, expect, it } from "vitest";
import type { AuditEntry, AuditFamille, AuditRepository } from "@/application/ports/audit-repository";
import { PurgerAudit } from "@/application/use-cases/purger-audit";

/**
 * Purge d'audit — cas limites (couverture 100 %, FR-030) : horodatage non
 * fourni, borné par l'horloge système.
 */

class MemoireAudit implements AuditRepository {
  async lister(): Promise<AuditEntry[]> {
    return [];
  }
  async compter(): Promise<number> {
    return 0;
  }
  async compterParFamille(): Promise<AuditFamille[]> {
    return [];
  }
  async supprimerAvant(tenantId: string, date: Date): Promise<number> {
    this.derniere = { tenantId, date };
    return 0;
  }
  derniere: { tenantId: string; date: Date } | null = null;
}

describe("PurgerAudit — cas limites", () => {
  it("utilise l'horloge courante quand aucun instant n'est fourni", async () => {
    const audit = new MemoireAudit();
    const avant = Date.now();

    const resultat = await new PurgerAudit(audit).executer({
      tenantId: "t1",
      jours: 365,
      confirmation: "PURGER",
    });

    expect(resultat.supprimes).toBe(0);
    expect(audit.derniere?.tenantId).toBe("t1");
    // La borne est calculée depuis maintenant : environ un an en arrière.
    expect(audit.derniere!.date.getTime()).toBeGreaterThan(avant - 367 * 86_400_000);
    expect(audit.derniere!.date.getTime()).toBeLessThan(avant);
  });
});
