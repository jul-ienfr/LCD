import { describe, expect, it } from "vitest";
import { CreerCanal } from "@/application/use-cases/creer-canal";
import { SupprimerCanal } from "@/application/use-cases/supprimer-canal";
import { CanalRepositoryMemoire } from "../helpers/canal-repository-memoire";

const base = {
  tenantId: "t-supp0001",
  logementId: "l-supp0002",
};

describe("SupprimerCanal", () => {
  it("supprime un canal existant", async () => {
    const repo = new CanalRepositoryMemoire();
    const canal = await new CreerCanal(repo).executer({
      ...base,
      code: "airbnb",
    });

    await new SupprimerCanal(repo).executer(base.tenantId, canal.id);

    expect(repo.rows).toHaveLength(0);
  });

  it("refuse un canal introuvable", async () => {
    await expect(
      new SupprimerCanal(new CanalRepositoryMemoire()).executer(
        base.tenantId,
        "absent",
      ),
    ).rejects.toMatchObject({ code: "CANAL_INVALIDE" });
  });
});
