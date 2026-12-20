/**
 * Réception et import des factures électroniques entrantes (spec 011, FR-013,
 * T044). Module pur : Analyse un XML Factur-X (CII EN 16931), CII ou UBL 2.1
 * produit par un fournisseur, sans dépendance XML externe, et propose les
 * dépenses rapprochables par montant TTC et date.
 */

import { dateIsoValide } from "./calendrier";
import type { FormatElectronique } from "./facturation-electronique";

export type StatutFactureEntrante = "a_rapprocher" | "rapprochee";

export interface FactureEntrante {
  id: string;
  tenantId: string;
  empreinte: string;
  format: FormatElectronique;
  numero: string;
  fournisseurNom: string;
  dateEmission: string;
  montantHtCentimes: number;
  tvaCentimes: number;
  montantTtcCentimes: number;
  devise: string;
  statut: StatutFactureEntrante;
  depenseId: string | null;
  rapprocheeLe: Date | null;
  contenuXml: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface FactureEntranteAnalysee {
  format: FormatElectronique;
  numero: string;
  fournisseurNom: string;
  dateEmission: string;
  montantHtCentimes: number;
  tvaCentimes: number;
  montantTtcCentimes: number;
}

function decoderXml(valeur: string): string {
  return valeur
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .trim();
}

function extraire(xml: string, motif: RegExp, champ: string): string {
  const trouve = motif.exec(xml);
  if (!trouve) {
    throw new Error(`Champ « ${champ} » absent de la facture électronique.`);
  }
  return decoderXml(String(trouve[1]));
}

function centimes(valeur: string, champ: string): number {
  const montant = Number(valeur.replace(",", "."));
  if (!Number.isFinite(montant) || montant < 0) {
    throw new Error(`Montant « ${champ} » invalide dans la facture électronique.`);
  }
  return Math.round(montant * 100);
}

function date102(valeur: string): string {
  const trouve = /^(\d{4})(\d{2})(\d{2})$/.exec(valeur);
  if (!trouve) {
    throw new Error("Date d'émission invalide dans la facture électronique.");
  }
  return `${trouve[1]}-${trouve[2]}-${trouve[3]}`;
}

/** Analyse un XML entrant (Factur-X/CII ou UBL) et en extrait les montants. */
export function analyserFactureEntrante(xml: string): FactureEntranteAnalysee {
  const brut = xml.trim();
  let format: FormatElectronique;
  let numero: string;
  let fournisseurNom: string;
  let dateEmission: string;
  let ht: string;
  let tva: string;
  let ttc: string;

  if (brut.includes("<rsm:CrossIndustryInvoice")) {
    format = brut.includes("urn:cen.eu:en16931:2017") ? "factur-x" : "cii";
    numero = extraire(
      brut,
      /<rsm:ExchangedDocument>[\s\S]*?<ram:ID>([^<]+)<\/ram:ID>/,
      "numéro",
    );
    fournisseurNom = extraire(
      brut,
      /<ram:SellerTradeParty>[\s\S]*?<ram:Name>([^<]+)<\/ram:Name>/,
      "fournisseur",
    );
    dateEmission = date102(
      extraire(
        brut,
        /<rsm:ExchangedDocument>[\s\S]*?<udt:DateTimeString format="102">([^<]+)<\/udt:DateTimeString>/,
        "date",
      ),
    );
    ht = extraire(brut, /<ram:TaxBasisTotalAmount>([^<]+)<\/ram:TaxBasisTotalAmount>/, "total HT");
    tva = extraire(brut, /<ram:TaxTotalAmount[^>]*>([^<]+)<\/ram:TaxTotalAmount>/, "TVA");
    ttc = extraire(brut, /<ram:GrandTotalAmount>([^<]+)<\/ram:GrandTotalAmount>/, "total TTC");
  } else if (
    brut.includes("urn:oasis:names:specification:ubl") &&
    brut.includes("<Invoice")
  ) {
    format = "ubl";
    numero = extraire(brut, /<cbc:ID>([^<]+)<\/cbc:ID>/, "numéro");
    fournisseurNom = extraire(
      brut,
      /<cac:AccountingSupplierParty>[\s\S]*?<cbc:RegistrationName>([^<]+)<\/cbc:RegistrationName>/,
      "fournisseur",
    );
    dateEmission = extraire(brut, /<cbc:IssueDate>([^<]+)<\/cbc:IssueDate>/, "date");
    ht = extraire(brut, /<cbc:TaxExclusiveAmount[^>]*>([^<]+)<\/cbc:TaxExclusiveAmount>/, "total HT");
    tva = extraire(brut, /<cbc:TaxAmount[^>]*>([^<]+)<\/cbc:TaxAmount>/, "TVA");
    ttc = extraire(brut, /<cbc:TaxInclusiveAmount[^>]*>([^<]+)<\/cbc:TaxInclusiveAmount>/, "total TTC");
  } else {
    throw new Error(
      "Format de facture électronique non reconnu (Factur-X, CII ou UBL attendu).",
    );
  }

  if (!dateIsoValide(dateEmission)) {
    throw new Error("Date d'émission invalide dans la facture électronique.");
  }

  return {
    format,
    numero,
    fournisseurNom,
    dateEmission,
    montantHtCentimes: centimes(ht, "total HT"),
    tvaCentimes: centimes(tva, "TVA"),
    montantTtcCentimes: centimes(ttc, "total TTC"),
  };
}

/** Une dépense est rapprochable si même montant TTC et date à ± 30 jours. */
export function depenseRapprochable(
  facture: Pick<FactureEntranteAnalysee, "dateEmission" | "montantTtcCentimes">,
  depense: { dateDepense: string; montantCentimes: number },
): boolean {
  if (depense.montantCentimes !== facture.montantTtcCentimes) return false;
  const ecartJours =
    Math.abs(Date.parse(facture.dateEmission) - Date.parse(depense.dateDepense)) /
    86_400_000;
  return ecartJours <= 30;
}
