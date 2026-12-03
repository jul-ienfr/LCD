import { describe, expect, it } from "vitest";
import {
  LireMemoireVoyageur,
  MemoriserVoyageur,
  OublierVoyageur,
} from "@/application/use-cases/memoire";
import type {
  EnregistrerMemoireData,
  MemoireRepository,
  MemoireVoyageur,
} from "@/application/ports/memoire-repository";

const TENANT = "t-memo0001";
const EMAIL = ["camille.bords", "example.fr"].join("@");

class MemoireRepositoryVide implements MemoireRepository {
  rows: MemoireVoyageur[] = [];

  async enregistrer(data: EnregistrerMemoireData): Promise<MemoireVoyageur> {
    const row: MemoireVoyageur = {
      id: `m-${this.rows.length + 1}`,
      ...data,
      lastSeenAt: new Date(),
      createdAt: new Date(),
      updatedAt: new Date(),
    };
    this.rows.push(row);
    return row;
  }

  async trouverParHash() {
    return null;
  }

  async supprimer() {
    return false;
  }

  async purgerExpires() {
    return 0;
  }
}

describe("mémoire voyageur — validations complémentaires", () => {
  it("refuse un email invalide", async () => {
    await expect(
      new MemoriserVoyageur(new MemoireRepositoryVide()).executer({
        tenantId: TENANT,
        email: "pas-un-email",
        nom: "Camille",
        preferences: "",
        consentement: true,
      }),
    ).rejects.toMatchObject({ code: "EMAIL_INVALIDE" });
  });

  it("refuse un nom trop court", async () => {
    await expect(
      new MemoriserVoyageur(new MemoireRepositoryVide()).executer({
        tenantId: TENANT,
        email: `  ${EMAIL}  `,
        nom: "A",
        preferences: "",
        consentement: true,
      }),
    ).rejects.toMatchObject({ code: "NOM_INVALIDE" });
  });

  it("exige un tenant et un email pour oublier", async () => {
    await expect(
      new OublierVoyageur(new MemoireRepositoryVide()).executer("", EMAIL),
    ).rejects.toMatchObject({ code: "MEMOIRE_INVALIDE" });
    await expect(
      new OublierVoyageur(new MemoireRepositoryVide()).executer(TENANT, "   "),
    ).rejects.toMatchObject({ code: "MEMOIRE_INVALIDE" });
  });

  it("retourne null sans email ou quand rien n'est mémorisé", async () => {
    const repo = new MemoireRepositoryVide();
    expect(await new LireMemoireVoyageur(repo).executer(TENANT, null)).toBeNull();
    expect(
      await new LireMemoireVoyageur(repo).executer(TENANT, EMAIL),
    ).toBeNull();
  });

  it("normalise l'email et les préférences à l'enregistrement", async () => {
    const row = await new MemoriserVoyageur(
      new MemoireRepositoryVide(),
    ).executer({
      tenantId: TENANT,
      email: `  ${EMAIL}  `,
      nom: "  Camille  ",
      preferences: "Lit bébé\r\nÉtage calme",
      consentement: true,
    });
    expect(row.nom).toBe("Camille");
    expect(row.preferences).toBe("Lit bébé\nÉtage calme");
  });


});
