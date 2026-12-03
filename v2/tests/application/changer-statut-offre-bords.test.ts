import { describe, expect, it } from "vitest";
import type { OffreRepository } from "@/application/ports/offre-repository";
import { ChangerStatutOffre } from "@/application/use-cases/changer-statut-offre";
import { OffreRepositoryMemoire } from "../helpers/offre-repository-memoire";

const tenantId = "11111111-1111-4111-8111-111111111111";

async function creerOffre(repo: OffreRepositoryMemoire) {
  return repo.creer({
    tenantId,
    prospectId: "33333333-3333-4333-8333-333333333333",
    logementId: null,
    titre: "Forfait FULL",
    montantCentimes: 14_900,
    notes: null,
  });
}

describe("ChangerStatutOffre — bords", () => {
  it("refuse une offre introuvable", async () => {
    const repo = new OffreRepositoryMemoire();
    await expect(
      new ChangerStatutOffre(repo).executer({
        tenantId,
        offreId: "00000000-0000-4000-8000-000000000000",
        statut: "envoyee",
      }),
    ).rejects.toMatchObject({ code: "OFFRE_INVALIDE" });
  });

  it("ne change rien si le statut demandé est déjà le statut courant", async () => {
    const repo = new OffreRepositoryMemoire();
    const offre = await creerOffre(repo);
    const resultat = await new ChangerStatutOffre(repo).executer({
      tenantId,
      offreId: offre.id,
      statut: "brouillon",
    });
    expect(resultat.id).toBe(offre.id);
    expect(resultat.statut).toBe("brouillon");
  });

  it("refuse une transition interdite", async () => {
    const repo = new OffreRepositoryMemoire();
    const offre = await creerOffre(repo);
    await expect(
      new ChangerStatutOffre(repo).executer({
        tenantId,
        offreId: offre.id,
        statut: "acceptee",
      }),
    ).rejects.toMatchObject({ code: "OFFRE_INVALIDE" });
  });

  it("refuse quand la mise à jour retourne null", async () => {
    const memo = new OffreRepositoryMemoire();
    const offre = await creerOffre(memo);
    const repo: OffreRepository = {
      creer: memo.creer.bind(memo),
      lister: memo.lister.bind(memo),
      listerParProspect: memo.listerParProspect.bind(memo),
      trouverParId: memo.trouverParId.bind(memo),
      changerStatut: async () => null,
    };
    await expect(
      new ChangerStatutOffre(repo).executer({
        tenantId,
        offreId: offre.id,
        statut: "envoyee",
      }),
    ).rejects.toMatchObject({ code: "OFFRE_INVALIDE" });
  });
});
