import { describe, expect, it } from "vitest";
import type { FournisseurCanal, LogementExterne, ResultatTestFournisseur } from "@/application/ports/fournisseur-canal";
import { AffecterFournisseur } from "@/application/use-cases/affecter-fournisseur";
import type { CodeFournisseur } from "@/domain/fournisseur";
import { FournisseurRepositoryMemoire } from "../helpers/fournisseur-repository-memoire";
import { LOGEMENT, TENANT } from "../helpers/identifiants-bords";

const base = {
  tenantId: TENANT,
  logementId: LOGEMENT,
};

function creerFauxFournisseur(
  code: CodeFournisseur,
  resultat: ResultatTestFournisseur,
): FournisseurCanal {
  return {
    code,
    mode: "complet",
    capacites: {
      ecritureDisponibilites: true,
      ecritureTarifs: true,
      ecritureRestrictions: true,
      lectureReservations: true,
      webhooks: true,
      marqueBlanche: false,
      messaging: false,
      multiUnite: false,
      googleVr: false,
    },
    testerConnexion: async () => resultat,
    listerLogements: async (): Promise<LogementExterne[]> => [],
    recupererReservations: async () => [],
    pousserDisponibilites: async () => {},
    pousserTarifs: async () => {},
    pousserRestrictions: async () => {},
    verifierWebhook: async () => true,
  };
}

describe("AffecterFournisseur — bords", () => {
  it("refuse un identifiant de logement externe invalide", async () => {
    const repo = new FournisseurRepositoryMemoire();
    await repo.definirActivation("beds24", true, "super-admin");
    await expect(
      new AffecterFournisseur(repo).executer({
        ...base,
        fournisseurCode: "beds24",
        externalPropertyId: "z".repeat(161),
      }),
    ).rejects.toMatchObject({ code: "FOURNISSEUR_INVALIDE" });
  });

  it("refuse un identifiant de type de chambre invalide", async () => {
    const repo = new FournisseurRepositoryMemoire();
    await repo.definirActivation("beds24", true, "super-admin");
    await expect(
      new AffecterFournisseur(repo).executer({
        ...base,
        fournisseurCode: "beds24",
        externalRoomTypeId: "x".repeat(161),
      }),
    ).rejects.toMatchObject({ code: "FOURNISSEUR_INVALIDE" });
  });

  it("refuse un identifiant de plan tarifaire invalide", async () => {
    const repo = new FournisseurRepositoryMemoire();
    await repo.definirActivation("beds24", true, "super-admin");
    await expect(
      new AffecterFournisseur(repo).executer({
        ...base,
        fournisseurCode: "beds24",
        externalRatePlanId: "y".repeat(161),
      }),
    ).rejects.toMatchObject({ code: "FOURNISSEUR_INVALIDE" });
  });

  it("trace l'échec quand l'exception levée n'est pas une Error", async () => {
    const repo = new FournisseurRepositoryMemoire();
    await repo.definirActivation("beds24", true, "super-admin");
    const faux = {
      ...creerFauxFournisseur("beds24", { ok: true, message: "ok" }),
      testerConnexion: async () => {
        throw "panne brutale";
      },
    };
    const affectation = await new AffecterFournisseur(repo, () => faux).executer({
      ...base,
      fournisseurCode: "beds24",
    });
    expect(affectation.dernierStatut).toBe("erreur");
    expect(affectation.dernierMessage).toContain("panne brutale");
  });

  it("retombe sur null quand la trim des identifiants est vide", async () => {
    const repo = new FournisseurRepositoryMemoire();
    await repo.definirActivation("beds24", true, "super-admin");
    const affectation = await new AffecterFournisseur(repo).executer({
      ...base,
      fournisseurCode: "beds24",
      externalPropertyId: "   ",
      externalRoomTypeId: "   ",
      externalRatePlanId: "   ",
    });
    expect(affectation.externalPropertyId).toBeNull();
    expect(affectation.externalRoomTypeId).toBeNull();
    expect(affectation.externalRatePlanId).toBeNull();
  });
});
