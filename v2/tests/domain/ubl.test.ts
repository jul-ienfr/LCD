import { describe, expect, it } from "vitest";
import type { Facture } from "@/domain/facture";
import { genererUblXml } from "@/domain/ubl";

const facture: Facture = {
  id: "facture-ubl",
  tenantId: "t1",
  logementId: "l1",
  reservationId: null,
  numero: "FAC-2026-0007",
  clientNom: "Dupont & Fils",
  clientEmail: null,
  dateEmission: "2026-12-01",
  echeance: "2026-12-31",
  montantHtCentimes: 84_000,
  tvaCentimes: 8_400,
  taxeSejourCentimes: 1_400,
  montantTtcCentimes: 93_800,
  statut: "emise",
  notes: "Séjour <Noël>",
  lignes: [
    {
      designation: "Séjour 7 nuits",
      quantite: 7,
      prixUnitaireCentimes: 12_000,
      totalCentimes: 84_000,
    },
  ],
  createdAt: new Date("2026-12-01T10:00:00Z"),
  updatedAt: new Date("2026-12-01T10:00:00Z"),
};

describe("UBL 2.1 — facture électronique", () => {
  it("produit une facture complète avec échéance, notes, adresse et SIREN", () => {
    const xml = genererUblXml(facture, {
      vendeurNom: "LCD & Co",
      vendeurAdresse: "12 rue des Lilas, 75011 Paris",
      vendeurSiren: "123456789",
      pays: "DE",
      tauxTvaBp: 1_000,
    });
    expect(xml).toContain("urn:oasis:names:specification:ubl");
    expect(xml).toContain("<cbc:ID>FAC-2026-0007</cbc:ID>");
    expect(xml).toContain("<cbc:IssueDate>2026-12-01</cbc:IssueDate>");
    expect(xml).toContain("<cbc:DueDate>2026-12-31</cbc:DueDate>");
    expect(xml).toContain("<cbc:Note>Séjour &lt;Noël&gt;</cbc:Note>");
    expect(xml).toContain("<cbc:StreetName>12 rue des Lilas, 75011 Paris</cbc:StreetName>");
    expect(xml).toContain("<cbc:IdentificationCode>DE</cbc:IdentificationCode>");
    expect(xml).toContain("<cbc:CompanyID>123456789</cbc:CompanyID>");
    expect(xml).toContain("<cbc:Name>Dupont &amp; Fils</cbc:Name>");
    expect(xml).toContain("<cbc:TaxInclusiveAmount currencyID=\"EUR\">938.00</cbc:TaxInclusiveAmount>");
    expect(xml).toContain("<cbc:Percent>10.00</cbc:Percent>");
  });

  it("omet les champs facultatifs absents et retombe sur FR", () => {
    const xml = genererUblXml(
      { ...facture, echeance: null, notes: "   " },
      { vendeurNom: "LCD", tauxTvaBp: 0 },
    );
    expect(xml).not.toContain("DueDate");
    expect(xml).not.toContain("cbc:Note");
    expect(xml).not.toContain("CompanyID");
  });

  it("écrit le pays FR par défaut quand l'adresse est fournie sans pays", () => {
    const xml = genererUblXml(facture, {
      vendeurNom: "LCD",
      vendeurAdresse: "1 rue de la Paix",
      tauxTvaBp: 2_000,
    });
    expect(xml).toContain("<cbc:IdentificationCode>FR</cbc:IdentificationCode>");
    expect(xml).toContain("<cbc:Percent>20.00</cbc:Percent>");
  });
});
