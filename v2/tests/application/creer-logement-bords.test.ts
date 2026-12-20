import { describe, expect, it } from "vitest";
import { CreerLogement } from "@/application/use-cases/creer-logement";
import { LogementRepositoryMemoire } from "../helpers/logement-repository-memoire";

const tenantId = "11111111-1111-4111-8111-111111111111";

describe("CreerLogement — bords", () => {
  it("refuse un tenantId vide", async () => {
    await expect(
      new CreerLogement(new LogementRepositoryMemoire()).executer({
        tenantId: "   ",
        code: "LOG-1",
        nom: "Santa Severa",
      }),
    ).rejects.toMatchObject({ code: "TENANT_INVALIDE" });
  });

  it("refuse un nom de logement hors bornes", async () => {
    await expect(
      new CreerLogement(new LogementRepositoryMemoire()).executer({
        tenantId,
        code: "LOG-1",
        nom: "x",
      }),
    ).rejects.toMatchObject({ code: "NOM_INVALIDE" });
  });

  it("refuse une capacité hors bornes et respecte le mode demandé", async () => {
    await expect(
      new CreerLogement(new LogementRepositoryMemoire()).executer({
        tenantId,
        code: "LOG-1",
        nom: "Santa Severa",
        capaciteMax: 0,
      }),
    ).rejects.toMatchObject({ code: "CAPACITE_INVALIDE" });

    const logement = await new CreerLogement(
      new LogementRepositoryMemoire(),
    ).executer({
      tenantId,
      code: "LOG-2",
      nom: "Santa Severa",
      modeReservation: "demande",
    });
    expect(logement.modeReservation).toBe("demande");
  });
});
