import { describe, expect, it } from "vitest";
import { EnregistrerPreuve } from "@/application/use-cases/preuve-tranquillite";
import type { PreuvesTranquilliteRepository } from "@/application/ports/preuves-tranquillite-repository";
import type { LogementRepository } from "@/application/ports/logement-repository";

/**
 * Carnet de tranquillité — cas limites (couverture 100 %, FR-030) : référence
 * invalide refusée avant toute lecture.
 */

describe("EnregistrerPreuve — cas limites", () => {
  it("refuse une référence invalide", async () => {
    const uc = new EnregistrerPreuve(
      {} as unknown as PreuvesTranquilliteRepository,
      {} as unknown as LogementRepository,
    );

    await expect(
      uc.executer({
        tenantId: "t1",
        logementId: "l1",
        ref: "ab",
        type: "db",
        date: "2026-10-20",
      }),
    ).rejects.toMatchObject({ code: "PREUVE_INVALIDE" });
  });
});
