/**
 * Production UBL 2.1 (Invoice) pour les tenants dont le pays/les formats
 * actifs retiennent UBL (spec 011, FR-013 / FR-014). Module pur, même modèle
 * de facture que le générateur Factur-X (CII EN 16931).
 */

import type { Facture } from "./facture";
import type { FacturXOptions } from "./factur-x";

function echapperXml(valeur: string): string {
  return valeur
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function montant(centimes: number): string {
  return (centimes / 100).toFixed(2);
}

function taux(tauxTvaBp: number): string {
  return (tauxTvaBp / 100).toFixed(2);
}

/** Produit un XML UBL 2.1 Invoice minimal mais structuré EN 16931. */
export function genererUblXml(
  facture: Facture,
  options: FacturXOptions,
): string {
  const echeance = facture.echeance
    ? `  <cbc:DueDate>${facture.echeance}</cbc:DueDate>\n`
    : "";
  const note = facture.notes?.trim()
    ? `  <cbc:Note>${echapperXml(facture.notes.trim())}</cbc:Note>\n`
    : "";
  const adresse = options.vendeurAdresse?.trim()
    ? `      <cac:PostalAddress><cbc:StreetName>${echapperXml(options.vendeurAdresse.trim())}</cbc:StreetName><cac:Country><cbc:IdentificationCode>${options.pays ?? "FR"}</cbc:IdentificationCode></cac:Country></cac:PostalAddress>\n`
    : "";
  const siren = options.vendeurSiren
    ? `<cbc:CompanyID>${echapperXml(options.vendeurSiren)}</cbc:CompanyID>`
    : "";

  const lignes = facture.lignes
    .map(
      (ligne, index) => `  <cac:InvoiceLine>
    <cbc:ID>${index + 1}</cbc:ID>
    <cbc:InvoicedQuantity unitCode="C62">${ligne.quantite}</cbc:InvoicedQuantity>
    <cbc:LineExtensionAmount currencyID="EUR">${montant(ligne.totalCentimes)}</cbc:LineExtensionAmount>
    <cac:Item>
      <cbc:Name>${echapperXml(ligne.designation)}</cbc:Name>
      <cac:ClassifiedTaxCategory>
        <cbc:ID>S</cbc:ID>
        <cbc:Percent>${taux(options.tauxTvaBp)}</cbc:Percent>
        <cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme>
      </cac:ClassifiedTaxCategory>
    </cac:Item>
    <cac:Price><cbc:PriceAmount currencyID="EUR">${montant(ligne.prixUnitaireCentimes)}</cbc:PriceAmount></cac:Price>
  </cac:InvoiceLine>`,
    )
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<Invoice xmlns="urn:oasis:names:specification:ubl:schema:xsd:Invoice-2" xmlns:cac="urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2" xmlns:cbc="urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2">
  <cbc:ID>${echapperXml(facture.numero)}</cbc:ID>
  <cbc:IssueDate>${facture.dateEmission}</cbc:IssueDate>
${echeance}  <cbc:InvoiceTypeCode>380</cbc:InvoiceTypeCode>
  <cbc:DocumentCurrencyCode>EUR</cbc:DocumentCurrencyCode>
${note}  <cac:AccountingSupplierParty>
    <cac:Party>
      <cac:PartyName><cbc:Name>${echapperXml(options.vendeurNom)}</cbc:Name></cac:PartyName>
${adresse}      <cac:PartyLegalEntity>
        <cbc:RegistrationName>${echapperXml(options.vendeurNom)}</cbc:RegistrationName>${siren}
      </cac:PartyLegalEntity>
    </cac:Party>
  </cac:AccountingSupplierParty>
  <cac:AccountingCustomerParty>
    <cac:Party><cac:PartyName><cbc:Name>${echapperXml(facture.clientNom)}</cbc:Name></cac:PartyName></cac:Party>
  </cac:AccountingCustomerParty>
  <cac:TaxTotal>
    <cbc:TaxAmount currencyID="EUR">${montant(facture.tvaCentimes)}</cbc:TaxAmount>
    <cac:TaxSubtotal>
      <cbc:TaxableAmount currencyID="EUR">${montant(facture.montantHtCentimes)}</cbc:TaxableAmount>
      <cbc:TaxAmount currencyID="EUR">${montant(facture.tvaCentimes)}</cbc:TaxAmount>
      <cac:TaxCategory><cbc:ID>S</cbc:ID><cbc:Percent>${taux(options.tauxTvaBp)}</cbc:Percent><cac:TaxScheme><cbc:ID>VAT</cbc:ID></cac:TaxScheme></cac:TaxCategory>
    </cac:TaxSubtotal>
  </cac:TaxTotal>
${lignes}
  <cac:LegalMonetaryTotal>
    <cbc:LineExtensionAmount currencyID="EUR">${montant(facture.montantHtCentimes)}</cbc:LineExtensionAmount>
    <cbc:TaxExclusiveAmount currencyID="EUR">${montant(facture.montantHtCentimes)}</cbc:TaxExclusiveAmount>
    <cbc:TaxInclusiveAmount currencyID="EUR">${montant(facture.montantTtcCentimes)}</cbc:TaxInclusiveAmount>
    <cbc:PayableAmount currencyID="EUR">${montant(facture.montantTtcCentimes)}</cbc:PayableAmount>
  </cac:LegalMonetaryTotal>
</Invoice>
`;
}
