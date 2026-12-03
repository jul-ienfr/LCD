import { describe, expect, it } from "vitest";
import { CreerDemandeSejour } from "@/application/use-cases/creer-demande-sejour";
import { DemandeSejourRepositoryMemoire } from "../helpers/demande-sejour-repository-memoire";
import { courriel, TENANT } from "../helpers/identifiants-bords";

const BASE = {
  tenantId: TENANT,
  ref: "DEM-9001",
  nom: "  Camille Durand  ",
  email: courriel("camille"),
};

describe("CreerDemandeSejour — bords", () => {
  it("refuse un tenant vide", async () => {
    await expect(
      new CreerDemandeSejour(new DemandeSejourRepositoryMemoire()).executer({
        ...BASE,
        tenantId: "",
      }),
    ).rejects.toMatchObject({ code: "TENANT_INVALIDE" });
  });

  it("normalise une demande minimale : optionnels absents, source par défaut", async () => {
    const repo = new DemandeSejourRepositoryMemoire();
    const { demande, dejaEnregistree } = await new CreerDemandeSejour(
      repo,
    ).executer({
      ...BASE,
      telephone: "   ",
      arrivee: undefined,
      depart: undefined,
      voyageurs: undefined,
      message: "   ",
      logementId: null,
      source: undefined,
    });

    expect(dejaEnregistree).toBe(false);
    expect(demande.nom).toBe("Camille Durand");
    expect(demande.telephone).toBeNull();
    expect(demande.arrivee).toBeNull();
    expect(demande.depart).toBeNull();
    expect(demande.voyageurs).toBe(1);
    expect(demande.message).toBeNull();
    expect(demande.logementId).toBeNull();
    expect(demande.source).toBe("site");
  });

  it("ramène une source uniquement faite d'espaces à « site »", async () => {
    const repo = new DemandeSejourRepositoryMemoire();
    const { demande } = await new CreerDemandeSejour(repo).executer({
      ...BASE,
      ref: "DEM-9002",
      source: "   ",
    });
    expect(demande.source).toBe("site");
  });
});
