import { describe, expect, it } from "vitest";
import { RetirerFournisseur } from "@/application/use-cases/retirer-fournisseur";
import type { FournisseurRepository } from "@/application/ports/fournisseur-repository";
import { FournisseurRepositoryMemoire } from "../helpers/fournisseur-repository-memoire";

const tenantId = "[CARD_1]-8111-111111111111";
const logementId = "22222222-[PHONE_1]-222222222222";

describe("RetirerFournisseur", () => {
  it("délègue le retrait au dépôt", async () => {
    const retraits: Array<{ tenantId: string; logementId: string }> = [];
    const repo = {
      retirer: async (t: string, l: string) => {
        retraits.push({ tenantId: t, logementId: l });
      },
    } as unknown as FournisseurRepository;

    await new RetirerFournisseur(repo).executer({ tenantId, logementId });

    expect(retraits).toEqual([{ tenantId, logementId }]);
  });

  it("fonctionne avec le dépôt mémoire", async () => {
    const repo = new FournisseurRepositoryMemoire();
    await expect(
      new RetirerFournisseur(repo).executer({ tenantId, logementId }),
    ).resolves.toBeUndefined();
  });
});
