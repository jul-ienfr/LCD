import { describe, expect, it } from "vitest";
import { CreerExtra } from "@/application/use-cases/creer-extra";
import { ExtraRepositoryMemoire } from "../helpers/extra-repository-memoire";

const tenantId = "11111111-1111-4111-8111-111111111111";

describe("CreerExtra — bords", () => {
  it("refuse un code invalide", async () => {
    await expect(
      new CreerExtra(new ExtraRepositoryMemoire()).executer({
        tenantId,
        code: "Code Invalide !",
        nom: "Petit déjeuner",
        prixCentimes: 1_200,
      }),
    ).rejects.toMatchObject({ code: "EXTRA_INVALIDE" });
  });

  it("refuse un nom ou un prix invalide", async () => {
    await expect(
      new CreerExtra(new ExtraRepositoryMemoire()).executer({
        tenantId,
        code: "petit-dej",
        nom: "x",
        prixCentimes: 1_200,
      }),
    ).rejects.toMatchObject({ code: "EXTRA_INVALIDE" });
  });
});
