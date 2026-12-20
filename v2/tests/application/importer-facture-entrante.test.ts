import { describe, expect, it } from "vitest";
import { ImporterFactureEntrante } from "@/application/use-cases/importer-facture-entrante";
import type { Facture } from "@/domain/facture";
import { genererFacturXXml } from "@/domain/factur-x";
import { FacturationElectroniqueRepositoryMemoire } from "../helpers/facturation-electronique-repository-memoire";

const facture: Facture = {
  id: "f1",
  tenantId: "t1",
  logementId: "l1",
  reservationId: null,
  numero: "FOUR-2026-001",
  clientNom: "Fournisseur Test",
  clientEmail: null,
  dateEmission: "2026-12-02",
  echeance: null,
  montantHtCentimes: 20_000,
  tvaCentimes: 2_000,
  taxeSejourCentimes: 0,
  montantTtcCentimes: 22_000,
  statut: "emise",
  notes: null,
  lignes: [
    {
      designation: "Produits",
      quantite: 1,
      prixUnitaireCentimes: 20_000,
      totalCentimes: 20_000,
    },
  ],
  createdAt: new Date("2026-12-02T10:00:00Z"),
  updatedAt: new Date("2026-12-02T10:00:00Z"),
};

describe("importer une facture électronique entrante (FR-013, T044)", () => {
  it("importe une Factur-X fournisseur puis reconnaît le doublon", async () => {
    const depot = new FacturationElectroniqueRepositoryMemoire();
    const cas = new ImporterFactureEntrante(depot);
    const xml = genererFacturXXml(facture, {
      vendeurNom: "Fournisseur & Cie",
      tauxTvaBp: 1_000,
    });

    const premier = await cas.executer({ tenantId: "t1", xml });
    expect(premier.creee).toBe(true);
    expect(premier.facture.fournisseurNom).toBe("Fournisseur & Cie");
    expect(premier.facture.numero).toBe("FOUR-2026-001");
    expect(premier.facture.montantTtcCentimes).toBe(22_000);
    expect(premier.facture.statut).toBe("a_rapprocher");
    expect(premier.facture.empreinte).toMatch(/^[0-9a-f]{64}$/);

    const second = await cas.executer({ tenantId: "t1", xml });
    expect(second.creee).toBe(false);
    expect(second.facture.id).toBe(premier.facture.id);
    expect(depot.entrantes).toHaveLength(1);
  });

  it("refuse un XML illisible", async () => {
    const cas = new ImporterFactureEntrante(
      new FacturationElectroniqueRepositoryMemoire(),
    );
    await expect(
      cas.executer({ tenantId: "t1", xml: "<pas-une-facture/>" }),
    ).rejects.toMatchObject({ code: "FACTURE_ENTRANTE_INVALIDE" });
  });
});
