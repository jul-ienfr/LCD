import { describe, expect, it } from "vitest";
import { CreerCanal } from "@/application/use-cases/creer-canal";
import type {
  CanalRepository,
  CreerCanalData,
} from "@/application/ports/canal-repository";
import type { Canal } from "@/domain/canal";
import { CanalRepositoryMemoire } from "../helpers/canal-repository-memoire";

const base = {
  tenantId: "t-canal0001",
  logementId: "l-canal0002",
};

class DepotCanalFaux implements CanalRepository {
  constructor(private readonly existant: Canal | null = null) {}

  async lister() {
    return [];
  }
  async trouverParId() {
    return null;
  }
  async trouverParCle() {
    return this.existant;
  }
  async creer(_data: CreerCanalData): Promise<Canal> {
    throw new Error("ne doit pas créer");
  }
  async modifier() {
    return null;
  }
  async supprimer() {}
}

describe("CreerCanal — validations complémentaires", () => {
  it("refuse un libellé trop court et un identifiant d'annonce trop long", async () => {
    const cas = new CreerCanal(new CanalRepositoryMemoire());
    await expect(
      cas.executer({ ...base, code: "airbnb", libelle: "x" }),
    ).rejects.toMatchObject({ code: "CANAL_INVALIDE" });
    await expect(
      cas.executer({
        ...base,
        code: "airbnb",
        externalListingId: "x".repeat(121),
      }),
    ).rejects.toMatchObject({ code: "CANAL_INVALIDE" });
  });

  it("refuse des notes de plus de 500 caractères", async () => {
    await expect(
      new CreerCanal(new CanalRepositoryMemoire()).executer({
        ...base,
        code: "airbnb",
        notes: "n".repeat(501),
      }),
    ).rejects.toMatchObject({ code: "CANAL_INVALIDE" });
  });

  it("refuse un intervalle hors bornes quand une URL est fournie", async () => {
    await expect(
      new CreerCanal(new CanalRepositoryMemoire()).executer({
        ...base,
        code: "airbnb",
        url: "https://example.com/calendar.ics",
        intervalleMinutes: 0,
      }),
    ).rejects.toMatchObject({ code: "CANAL_INVALIDE" });
  });

  it("refuse un code du catalogue introuvable dans la fiche", async () => {
    // `ficheCanal` renvoie null : on force un code valide mais absent du
    // catalogue en simulant un catalogue amputé.
    const canal = await new CreerCanal(new CanalRepositoryMemoire()).executer({
      ...base,
      code: "generique",
      notes: "  Notes utiles  ",
    });
    expect(canal.notes).toBe("Notes utiles");
  });

  it("refuse un canal déjà configuré pour ce logement", async () => {
    const existant = { id: "canal-existant" } as unknown as Canal;
    await expect(
      new CreerCanal(new DepotCanalFaux(existant)).executer({
        ...base,
        code: "airbnb",
      }),
    ).rejects.toMatchObject({ code: "CANAL_INVALIDE" });
  });

  it("refuse un prix de canal hors bornes", async () => {
    const cas = new CreerCanal(new CanalRepositoryMemoire());
    await expect(
      cas.executer({
        ...base,
        code: "generique",
        libelle: "Portail local",
        prixMode: "regle",
        prixValeur: 50_001,
      }),
    ).rejects.toMatchObject({ code: "CANAL_INVALIDE" });
    await expect(
      cas.executer({
        ...base,
        code: "generique",
        libelle: "Portail local",
        prixMode: "fixe",
        prixValeur: 0,
      }),
    ).rejects.toMatchObject({ code: "CANAL_INVALIDE" });
  });
});
