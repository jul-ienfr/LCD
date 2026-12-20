import { describe, expect, it } from "vitest";
import type { Facture } from "@/domain/facture";
import { genererFacturXXml } from "@/domain/factur-x";
import { genererUblXml } from "@/domain/ubl";
import {
  analyserFactureEntrante,
  depenseRapprochable,
} from "@/domain/facture-entrante";

const facture: Facture = {
  id: "f1",
  tenantId: "t1",
  logementId: "l1",
  reservationId: null,
  numero: "FAC-2026-0003",
  clientNom: "Client Test",
  clientEmail: null,
  dateEmission: "2026-11-20",
  echeance: "2026-12-20",
  montantHtCentimes: 84_000,
  tvaCentimes: 8_400,
  taxeSejourCentimes: 1_400,
  montantTtcCentimes: 93_800,
  statut: "emise",
  notes: null,
  lignes: [
    {
      designation: "Séjour",
      quantite: 7,
      prixUnitaireCentimes: 12_000,
      totalCentimes: 84_000,
    },
  ],
  createdAt: new Date("2026-11-20T10:00:00Z"),
  updatedAt: new Date("2026-11-20T10:00:00Z"),
};

const options = {
  vendeurNom: "LCD Parc",
  vendeurAdresse: "12 rue des Lilas",
  vendeurSiren: "123456789",
  tauxTvaBp: 1_000,
};

describe("facture entrante — analyse XML (spec 011, T044)", () => {
  it("analyse une Factur-X (CII EN 16931) produite par le SaaS", () => {
    const xml = genererFacturXXml(facture, options);
    const analysee = analyserFactureEntrante(xml);
    expect(analysee).toEqual({
      format: "factur-x",
      numero: "FAC-2026-0003",
      fournisseurNom: "LCD Parc",
      dateEmission: "2026-11-20",
      montantHtCentimes: 84_000,
      tvaCentimes: 8_400,
      montantTtcCentimes: 93_800,
    });
  });

  it("analyse un CII sans profil Factur-X et accepte la virgule décimale", () => {
    const xml = genererFacturXXml(facture, options)
      .replace("urn:cen.eu:en16931:2017", "urn:exemple:cii")
      .replace("<ram:TaxBasisTotalAmount>840.00", "<ram:TaxBasisTotalAmount>840,50");
    const analysee = analyserFactureEntrante(xml);
    expect(analysee.format).toBe("cii");
    expect(analysee.montantHtCentimes).toBe(84_050);
  });

  it("analyse un UBL 2.1", () => {
    const xml = genererUblXml(facture, options);
    const analysee = analyserFactureEntrante(xml);
    expect(analysee).toEqual({
      format: "ubl",
      numero: "FAC-2026-0003",
      fournisseurNom: "LCD Parc",
      dateEmission: "2026-11-20",
      montantHtCentimes: 84_000,
      tvaCentimes: 8_400,
      montantTtcCentimes: 93_800,
    });
  });

  it("refuse un format inconnu ou incomplet", () => {
    expect(() => analyserFactureEntrante("<facture>inconnue</facture>")).toThrow(
      "Format de facture électronique non reconnu",
    );
    expect(() =>
      analyserFactureEntrante(
        '<root xmlns="urn:oasis:names:specification:ubl">sans facture</root>',
      ),
    ).toThrow("Format de facture électronique non reconnu");
  });

  it("refuse un champ ou une date invalide", () => {
    const facturX = genererFacturXXml(facture, options);
    expect(() =>
      analyserFactureEntrante(
        facturX.replace(
          "<ram:GrandTotalAmount>938.00</ram:GrandTotalAmount>",
          "",
        ),
      ),
    ).toThrow("Champ « total TTC » absent");
    expect(() =>
      analyserFactureEntrante(
        facturX.replace(
          '<udt:DateTimeString format="102">20261120</udt:DateTimeString>',
          '<udt:DateTimeString format="102">date!!</udt:DateTimeString>',
        ),
      ),
    ).toThrow("Date d'émission invalide");
    const ubl = genererUblXml(facture, options);
    expect(() =>
      analyserFactureEntrante(
        ubl.replace("<cbc:IssueDate>2026-11-20</cbc:IssueDate>", "<cbc:IssueDate>2026-13-40</cbc:IssueDate>"),
      ),
    ).toThrow("Date d'émission invalide");
  });

  it("refuse un montant non numérique ou négatif", () => {
    const facturX = genererFacturXXml(facture, options);
    expect(() =>
      analyserFactureEntrante(
        facturX.replace(
          "<ram:GrandTotalAmount>938.00</ram:GrandTotalAmount>",
          "<ram:GrandTotalAmount>abc</ram:GrandTotalAmount>",
        ),
      ),
    ).toThrow("Montant « total TTC » invalide");
    expect(() =>
      analyserFactureEntrante(
        facturX.replace(
          "<ram:GrandTotalAmount>938.00</ram:GrandTotalAmount>",
          "<ram:GrandTotalAmount>-5.00</ram:GrandTotalAmount>",
        ),
      ),
    ).toThrow("Montant « total TTC » invalide");
  });

  it("propose le rapprochement par montant TTC et date à ± 30 jours", () => {
    const analysee = analyserFactureEntrante(genererFacturXXml(facture, options));
    expect(
      depenseRapprochable(analysee, {
        montantCentimes: 93_800,
        dateDepense: "2026-12-20",
      }),
    ).toBe(true);
    expect(
      depenseRapprochable(analysee, {
        montantCentimes: 93_800,
        dateDepense: "2026-10-21",
      }),
    ).toBe(true);
    expect(
      depenseRapprochable(analysee, {
        montantCentimes: 93_800,
        dateDepense: "2027-01-01",
      }),
    ).toBe(false);
    expect(
      depenseRapprochable(analysee, {
        montantCentimes: 10_000,
        dateDepense: "2026-11-20",
      }),
    ).toBe(false);
  });
});
