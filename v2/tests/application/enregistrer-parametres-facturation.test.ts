import { describe, expect, it } from "vitest";
import { EnregistrerParametresFacturation } from "@/application/use-cases/enregistrer-parametres-facturation";
import { FacturationElectroniqueRepositoryMemoire } from "../helpers/facturation-electronique-repository-memoire";

describe("paramètres de facturation électronique par pays/tenant (FR-014, T045)", () => {
  it("enregistre un tenant étranger sans le bloquer", async () => {
    const depot = new FacturationElectroniqueRepositoryMemoire();
    const cas = new EnregistrerParametresFacturation(depot);
    const params = await cas.executer({
      tenantId: "t-de",
      pays: " de ",
      formats: ["ubl"],
    });
    expect(params).toEqual({ tenantId: "t-de", pays: "DE", formats: ["ubl"] });
    expect(await depot.trouverParametres("t-de")).toEqual(params);
  });

  it("refuse un code pays invalide", async () => {
    const cas = new EnregistrerParametresFacturation(
      new FacturationElectroniqueRepositoryMemoire(),
    );
    await expect(
      cas.executer({ tenantId: "t1", pays: "FRA", formats: ["factur-x"] }),
    ).rejects.toMatchObject({ code: "FACTURATION_INVALIDE" });
  });

  it("refuse une liste de formats vide, en doublon ou inconnue", async () => {
    const cas = new EnregistrerParametresFacturation(
      new FacturationElectroniqueRepositoryMemoire(),
    );
    for (const formats of [[], ["ubl", "ubl"], ["pdf"]]) {
      await expect(
        cas.executer({ tenantId: "t1", pays: "FR", formats }),
      ).rejects.toMatchObject({ code: "FACTURATION_INVALIDE" });
    }
  });
});
