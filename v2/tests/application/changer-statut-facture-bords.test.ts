import { describe, expect, it } from "vitest";
import type { FactureRepository } from "@/application/ports/facture-repository";
import { ChangerStatutFacture } from "@/application/use-cases/changer-statut-facture";
import { CreerFacture } from "@/application/use-cases/creer-facture";
import { FactureRepositoryMemoire } from "../helpers/facture-repository-memoire";

const tenantId = "11111111-1111-4111-8111-111111111111";
const logementId = "22222222-2222-4222-8222-222222222222";

async function creerBrouillon(repo: FactureRepositoryMemoire) {
  return new CreerFacture(repo).executer({
    tenantId,
    logementId,
    numero: `FAC-2026-${Math.floor(Math.random() * 9000 + 1000)}`,
    clientNom: "Client Bords",
    dateEmission: "2026-11-20",
    tvaCentimes: 0,
    taxeSejourCentimes: 0,
    lignes: [{ designation: "Séjour", quantite: 1, prixUnitaireCentimes: 10_000 }],
  });
}

describe("ChangerStatutFacture — bords", () => {
  it("refuse une facture introuvable", async () => {
    await expect(
      new ChangerStatutFacture(new FactureRepositoryMemoire()).executer({
        tenantId,
        factureId: "00000000-0000-4000-8000-000000000000",
        statut: "emise",
      }),
    ).rejects.toMatchObject({ code: "FACTURE_INVALIDE" });
  });

  it("ne change rien si le statut est déjà le statut courant", async () => {
    const repo = new FactureRepositoryMemoire();
    const facture = await creerBrouillon(repo);
    const resultat = await new ChangerStatutFacture(repo).executer({
      tenantId,
      factureId: facture.id,
      statut: "brouillon",
    });
    expect(resultat.id).toBe(facture.id);
    expect(resultat.statut).toBe("brouillon");
  });

  it("refuse quand la mise à jour retourne null", async () => {
    const memo = new FactureRepositoryMemoire();
    const facture = await creerBrouillon(memo);
    const repo: FactureRepository = {
      creer: memo.creer.bind(memo),
      listerParMois: memo.listerParMois.bind(memo),
      listerAEcheance: memo.listerAEcheance.bind(memo),
      trouver: memo.trouver.bind(memo),
      changerStatut: async () => null,
    };
    await expect(
      new ChangerStatutFacture(repo).executer({
        tenantId,
        factureId: facture.id,
        statut: "emise",
      }),
    ).rejects.toMatchObject({ code: "FACTURE_INVALIDE" });
  });
});
