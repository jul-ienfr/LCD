import { describe, expect, it } from "vitest";
import { DefinirPrixJour } from "@/application/use-cases/definir-prix-jour";
import { TarifRepositoryMemoire } from "../helpers/tarif-repository-memoire";

/**
 * Définition du prix d'une nuit — cas limites (couverture 100 %, FR-030) :
 * tenant et logement absents.
 */

describe("DefinirPrixJour — cas limites", () => {
  it("refuse un tenant vide", async () => {
    const uc = new DefinirPrixJour(new TarifRepositoryMemoire());
    await expect(
      uc.executer({
        tenantId: "",
        logementId: "l1",
        date: "2026-11-15",
        prixCentimes: 10_000,
      }),
    ).rejects.toMatchObject({ code: "TENANT_INVALIDE" });
  });

  it("refuse un logement vide", async () => {
    const uc = new DefinirPrixJour(new TarifRepositoryMemoire());
    await expect(
      uc.executer({
        tenantId: "t1",
        logementId: "",
        date: "2026-11-15",
        prixCentimes: 10_000,
      }),
    ).rejects.toMatchObject({ code: "TENANT_INVALIDE" });
  });
});
