import { describe, expect, it } from "vitest";
import { DeclarerSinistre } from "@/application/use-cases/sinistre";
import type { SinistresRepository } from "@/application/ports/sinistres-repository";
import type { LogementRepository } from "@/application/ports/logement-repository";

/**
 * Sinistres — cas limites (couverture 100 %, FR-030) : référence invalide
 * refusée avant toute lecture.
 */

describe("DeclarerSinistre — cas limites", () => {
  it("refuse une référence invalide", async () => {
    const uc = new DeclarerSinistre(
      {} as unknown as SinistresRepository,
      {} as unknown as LogementRepository,
    );

    await expect(
      uc.executer({
        tenantId: "t1",
        logementId: "l1",
        ref: "ab",
        type: "degat_eaux",
        date: "2026-10-20",
        description: "Fuite sous l'évier constatée au départ.",
        montantEstimeCentimes: 120_000,
      }),
    ).rejects.toMatchObject({ code: "SINISTRE_INVALIDE" });
  });
});
