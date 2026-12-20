import { describe, expect, it } from "vitest";
import { genererRapportStatistiquesPdf } from "@/infrastructure/adapters/pdf-rapport-statistiques";
import type { RapportStatistiques } from "@/lib/server/rapport-statistiques";

const rapport: RapportStatistiques = {
  periode: {
    debut: "2026-01-01",
    finIncluse: "2026-01-31",
    finExclue: "2026-02-01",
    libelle: "2026-01",
  },
  global: {
    logements: 1,
    nuitsVendues: 10,
    nuitsDisponibles: 31,
    tauxOccupation: 10 / 31,
    adrCentimes: 10_000,
    revparCentimes: 3_226,
    caTotalCentimes: 100_000,
    netCentimes: 70_000,
  },
  lignes: [
    {
      logementId: "log-1",
      logementNom: "Studio test",
      nuitsVendues: 10,
      nuitsDisponibles: 31,
      tauxOccupation: 10 / 31,
      adrCentimes: 10_000,
      revparCentimes: 3_226,
      caHebergementCentimes: 100_000,
      extrasCentimes: 0,
      caTotalCentimes: 100_000,
      commissionCentimes: 20_000,
      commissionCanalCentimes: 0,
      fraisCanalCentimes: 0,
      chargesCentimes: 10_000,
      coutMenageCentimes: 0,
      depensesCentimes: 0,
      netCentimes: 70_000,
      coutParNuitCentimes: 0,
    },
  ],
};

describe("PDF rapport statistiques", () => {
  it("produit un PDF non vide", async () => {
    const pdf = await genererRapportStatistiquesPdf(rapport);
    expect(pdf.byteLength).toBeGreaterThan(500);
    expect(new TextDecoder().decode(pdf.slice(0, 5))).toBe("%PDF-");
  });
});
