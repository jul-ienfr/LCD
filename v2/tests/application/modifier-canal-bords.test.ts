import { describe, expect, it } from "vitest";
import { CreerCanal } from "@/application/use-cases/creer-canal";
import { ModifierCanal } from "@/application/use-cases/modifier-canal";
import { CanalRepositoryMemoire } from "../helpers/canal-repository-memoire";

/**
 * Modification d'un canal — refus (couverture 100 %, FR-030).
 */

const base = {
  tenantId: "[CARD_1]-8111-111111111111",
  logementId: "22222222-[PHONE_1]-222222222222",
};

async function canalExistant(options: { externalListingId?: string } = {}) {
  const repo = new CanalRepositoryMemoire();
  const canal = await new CreerCanal(repo).executer({
    ...base,
    code: "airbnb",
    externalListingId: options.externalListingId ?? "111",
  });
  return { repo, canal, modifier: new ModifierCanal(repo) };
}

describe("ModifierCanal — refus", () => {
  it("refuse un libellé trop court ou trop long", async () => {
    const { canal, modifier } = await canalExistant();
    await expect(
      modifier.executer({ tenantId: base.tenantId, canalId: canal.id, libelle: "A" }),
    ).rejects.toThrow("nom du canal");
    await expect(
      modifier.executer({
        tenantId: base.tenantId,
        canalId: canal.id,
        libelle: "x".repeat(81),
      }),
    ).rejects.toThrow("nom du canal");
  });

  it("refuse un identifiant d'annonce trop long", async () => {
    const { canal, modifier } = await canalExistant();
    await expect(
      modifier.executer({
        tenantId: base.tenantId,
        canalId: canal.id,
        libelle: "Airbnb",
        externalListingId: "x".repeat(121),
      }),
    ).rejects.toThrow("identifiant d’annonce");
  });

  it("refuse un buffer hors bornes", async () => {
    const { canal, modifier } = await canalExistant();
    await expect(
      modifier.executer({
        tenantId: base.tenantId,
        canalId: canal.id,
        libelle: "Airbnb",
        bufferJours: 8,
      }),
    ).rejects.toThrow("buffer de ménage");
  });

  it("refuse des notes trop longues", async () => {
    const { canal, modifier } = await canalExistant();
    await expect(
      modifier.executer({
        tenantId: base.tenantId,
        canalId: canal.id,
        libelle: "Airbnb",
        notes: "x".repeat(501),
      }),
    ).rejects.toThrow("notes");
  });

  it("refuse un prix de canal hors bornes", async () => {
    const { canal, modifier } = await canalExistant();
    await expect(
      modifier.executer({
        tenantId: base.tenantId,
        canalId: canal.id,
        libelle: "Airbnb",
        prixMode: "regle",
        prixValeur: 50_001,
      }),
    ).rejects.toThrow("prix du canal");
  });

  it("efface l'identifiant et les notes quand ils sont vides", async () => {
    const { canal, modifier } = await canalExistant({ externalListingId: "111" });
    const modifie = await modifier.executer({
      tenantId: base.tenantId,
      canalId: canal.id,
      libelle: "Airbnb",
      externalListingId: "   ",
      notes: "   ",
    });
    expect(modifie.externalListingId).toBeNull();
    expect(modifie.notes).toBeNull();
    expect(modifie.cle).toBe("airbnb:principal");
  });

  it("refuse un canal qui disparaît pendant la modification", async () => {
    const { repo, canal } = await canalExistant();
    const perdant = new ModifierCanal(
      {
        ...repo,
        trouverParId: repo.trouverParId.bind(repo),
        modifier: async () => null,
      } as never,
    );
    await expect(
      perdant.executer({
        tenantId: base.tenantId,
        canalId: canal.id,
        libelle: "Airbnb",
      }),
    ).rejects.toThrow("Canal introuvable");
  });
});