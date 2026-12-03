import { describe, expect, it } from "vitest";
import { genererFacturXXml } from "@/domain/factur-x";
import type { Facture } from "@/domain/facture";

/**
 * Factur-X — branches de bord : facture minimale sans notes, sans échéance,
 * sans taxe de séjour (couverture 100 %).
 */
const minimale: Facture = {
  id: "facture-2",
  tenantId: "tenant-1",
  logementId: "logement-1",
  reservationId: null,
  numero: "FAC-2026-0002",
  clientNom: "Martin",
  clientEmail: null,
  dateEmission: "2026-11-21",
  echeance: null,
  montantHtCentimes: 50_000,
  tvaCentimes: 5_000,
  taxeSejourCentimes: 0,
  montantTtcCentimes: 55_000,
  statut: "emise",
  notes: null,
  lignes: [
    {
      designation: "Séjour",
      quantite: 1,
      prixUnitaireCentimes: 50_000,
      totalCentimes: 50_000,
    },
  ],
  createdAt: new Date("2026-11-21T10:00:00Z"),
  updatedAt: new Date("2026-11-21T10:00:00Z"),
};

describe("Factur-X : bords", () => {
  it("omet notes, échéance et taxe de séjour quand elles sont absentes ou nulles", () => {
    const xml = genererFacturXXml(minimale, {
      vendeurNom: "LCD Parc",
      tauxTvaBp: 1_000,
    });

    expect(xml).not.toContain("IncludedNote");
    expect(xml).not.toContain("SpecifiedTradePaymentTerms");
    expect(xml).not.toContain("Taxe de séjour");
    // Les totaux restent présents.
    expect(xml).toContain("<ram:GrandTotalAmount>550.00</ram:GrandTotalAmount>");
    expect(xml).toContain("<ram:ChargeTotalAmount>0.00</ram:ChargeTotalAmount>");
  });

  it("ignore des notes et une adresse uniquement composées d'espaces", () => {
    const xml = genererFacturXXml(
      { ...minimale, notes: "   " },
      {
        vendeurNom: "LCD",
        tauxTvaBp: 1_000,
        vendeurAdresse: "   ",
        mentionsLegales: "  ",
        mediation: "  ",
      },
    );

    expect(xml).not.toContain("PostalTradeAddress");
    expect(xml).not.toContain("IncludedNote");
  });
});
