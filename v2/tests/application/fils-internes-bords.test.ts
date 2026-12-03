import { beforeEach, describe, expect, it } from "vitest";
import type {
  FilsInternesRepository,
  FilInterne,
  FilInterneDetail,
  CreerFilInterneInput,
} from "@/application/ports/fils-internes-repository";
import { GererFilsInternes } from "@/application/use-cases/fils-internes";
import type { StatutFilInterne } from "@/domain/fil-interne";
import { LogementRepositoryMemoire } from "../helpers/logement-repository-memoire";

const TENANT = "11111111-1111-4111-8111-111111111111";

class FilsMemoire implements FilsInternesRepository {
  fils: FilInterneDetail[] = [];

  async lister(): Promise<FilInterneDetail[]> {
    return this.fils;
  }
  async trouver(_tenantId: string, id: string): Promise<FilInterneDetail | null> {
    return this.fils.find((fil) => fil.id === id) ?? null;
  }
  async creer(input: CreerFilInterneInput): Promise<FilInterne> {
    const maintenant = new Date();
    const fil: FilInterneDetail = {
      id: crypto.randomUUID(),
      tenantId: input.tenantId,
      logementId: input.logementId,
      logementNom: null,
      canal: input.canal,
      sujet: input.sujet,
      statut: "ouvert",
      creePar: input.creePar,
      dernierMessageAt: maintenant,
      createdAt: maintenant,
      updatedAt: maintenant,
      messages: [],
    };
    this.fils.push(fil);
    return fil;
  }
  async ajouterMessage(): Promise<never> {
    throw new Error("non utilisé");
  }
  async changerStatut(
    _tenantId: string,
    _id: string,
    _statut: StatutFilInterne,
  ): Promise<boolean> {
    return false;
  }
}

describe("GererFilsInternes — bords", () => {
  let gerer: GererFilsInternes;

  beforeEach(() => {
    gerer = new GererFilsInternes(new FilsMemoire(), new LogementRepositoryMemoire());
  });

  it("refuse un statut de fil invalide", async () => {
    await expect(
      gerer.changerStatut(TENANT, "fil-1", "inconnu"),
    ).rejects.toMatchObject({ code: "FIL_INTERNE_INVALIDE" });
  });

  it("refuse un fil introuvable", async () => {
    await expect(
      gerer.changerStatut(TENANT, "fil-absent", "ferme"),
    ).rejects.toMatchObject({ code: "FIL_INTERNE_INVALIDE" });
  });
});
