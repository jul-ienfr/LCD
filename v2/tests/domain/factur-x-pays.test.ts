import { describe, expect, it } from "vitest";
import type { Facture } from "@/domain/facture";
import { genererFacturXXml } from "@/domain/factur-x";

const facture: Facture = {
  id: "f-pays",
  tenantId: "t1",
  logementId: "l1",
  reservationId: null,
  numero: "FAC-2026-0010",
  clientNom: "Client",
  clientEmail: null,
  dateEmission: "2026-12-01",
  echeance: null,
  montantHtCentimes: 10_000,
  tvaCentimes: 0,
  taxeSejourCentimes: 0,
  montantTtcCentimes: 10_000,
  statut: "emise",
  notes: null,
  lignes: [
    {
      designation: "Séjour",
      quantite: 1,
      prixUnitaireCentimes: 10_000,
      totalCentimes: 10_000,
    },
  ],
  createdAt: new Date("2026-12-01T10:00:00Z"),
  updatedAt: new Date("2026-12-01T10:00:00Z"),
};

describe("Factur-X — pays du vendeur", () => {
  it("écrit le code pays fourni dans l'adresse", () => {
    const xml = genererFacturXXml(facture, {
      vendeurNom: "LCD DE",
      vendeurAdresse: "1 Strasse, Berlin",
      pays: "DE",
      tauxTvaBp: 1_900,
    });
    expect(xml).toContain("<ram:CountryID>DE</ram:CountryID>");
  });
});
