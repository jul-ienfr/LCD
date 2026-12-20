import { describe, expect, it } from "vitest";
import {
  COLONNES_EXPORT_COMPTABLE,
  COMPTE_BANQUE,
  COMPTE_CAISSE,
  COMPTE_CLIENTS,
  COMPTE_CRYPTO,
  COMPTE_FRAIS_CRYPTO,
  COMPTE_TAXE_SEJOUR,
  COMPTE_TVA_COLLECTEE,
  COMPTE_VENTES,
  DEVISE_EXPORT,
  VERSION_EXPORT_COMPTABLE,
  compteTresorerie,
  construireJournalComptable,
  versCellulesLigne,
  versLigneJournalPaiement,
  versLignesJournalFacture,
} from "@/domain/export-comptable";
import type { Facture } from "@/domain/facture";

function facture(overrides: Partial<Facture> = {}): Facture {
  return {
    id: "fact-1",
    tenantId: "tenant-1",
    logementId: "log-1",
    reservationId: null,
    numero: "FAC-2026-0001",
    clientNom: "Jean Dupont",
    clientEmail: "jean@example.com",
    dateEmission: "2026-03-15",
    echeance: null,
    montantHtCentimes: 100_000,
    tvaCentimes: 10_000,
    taxeSejourCentimes: 2_000,
    montantTtcCentimes: 112_000,
    statut: "emise",
    notes: null,
    lignes: [],
    createdAt: new Date(),
    updatedAt: new Date(),
    ...overrides,
  };
}

describe("export-comptable — schéma stable (T512)", () => {
  it("expose une version entière positive", () => {
    expect(Number.isInteger(VERSION_EXPORT_COMPTABLE)).toBe(true);
    expect(VERSION_EXPORT_COMPTABLE).toBeGreaterThan(0);
  });

  it("fige la liste et l'ordre des colonnes", () => {
    expect([...COLONNES_EXPORT_COMPTABLE]).toEqual([
      "version",
      "journal",
      "date",
      "piece",
      "compte",
      "libelle",
      "debit_centimes",
      "credit_centimes",
      "devise",
      "fournisseur",
      "actif_crypto",
      "montant_crypto",
      "taux_eur",
      "txid",
      "reseau",
      "statut_crypto",
    ]);
  });

  it("une ligne produit exactement une cellule par colonne", () => {
    const [ligne] = versLignesJournalFacture(facture());
    const cellules = versCellulesLigne(ligne!);
    expect(cellules).toHaveLength(COLONNES_EXPORT_COMPTABLE.length);
    expect(cellules[0]).toBe(VERSION_EXPORT_COMPTABLE);
    expect(cellules[COLONNES_EXPORT_COMPTABLE.indexOf("devise")]).toBe(
      DEVISE_EXPORT,
    );
  });
});

describe("compteTresorerie (T512)", () => {
  it("les espèces vont en caisse, les autres modes en banque", () => {
    expect(compteTresorerie("especes")).toBe(COMPTE_CAISSE);
    expect(compteTresorerie("cb")).toBe(COMPTE_BANQUE);
    expect(compteTresorerie("virement")).toBe(COMPTE_BANQUE);
    expect(compteTresorerie("cheque")).toBe(COMPTE_BANQUE);
    expect(compteTresorerie("autre")).toBe(COMPTE_BANQUE);
  });
});

describe("paiement crypto (T512)", () => {
  it("range le crypto dans le compte 512500 et équilibre les frais", () => {
    expect(compteTresorerie("crypto")).toBe(COMPTE_CRYPTO);
    const lignes = versLigneJournalPaiement({
      ref: "PAY-CRYPTO-1",
      datePaiement: "2026-03-15",
      montantCentimes: 50_000,
      mode: "crypto",
      fournisseur: "btcpay",
      crypto: {
        fournisseur: "btcpay",
        actif: "BTC",
        reseau: "bitcoin",
        montantCrypto: "0.0005",
        tauxEur: "100000",
        dateTaux: "2026-03-15",
        sourceTaux: "btcpay",
        txid: "tx-1",
        adresse: "bc1q...",
        confirmations: 2,
        statut: "confirme",
        fraisReseauCentimes: 500,
      },
    });
    const debit = lignes.reduce((s, l) => s + l.debitCentimes, 0);
    const credit = lignes.reduce((s, l) => s + l.creditCentimes, 0);
    expect(debit).toBe(credit);
    expect(lignes.find((l) => l.compte === COMPTE_CRYPTO)?.debitCentimes).toBe(
      49_500,
    );
    expect(
      lignes.find((l) => l.compte === COMPTE_FRAIS_CRYPTO)?.debitCentimes,
    ).toBe(500);
    expect(lignes.find((l) => l.compte === COMPTE_CLIENTS)?.creditCentimes).toBe(
      50_000,
    );
    expect(lignes[0]?.txid).toBe("tx-1");
  });
});

describe("versLignesJournalFacture (T512)", () => {
  it("produit une écriture équilibrée (débit TTC = crédits HT+TVA+taxe)", () => {
    const lignes = versLignesJournalFacture(facture());
    const debit = lignes.reduce((s, l) => s + l.debitCentimes, 0);
    const credit = lignes.reduce((s, l) => s + l.creditCentimes, 0);
    expect(debit).toBe(credit);
    expect(debit).toBe(112_000);
  });

  it("débite les clients et crédite ventes, TVA et taxe de séjour", () => {
    const lignes = versLignesJournalFacture(facture());
    const parCompte = new Map(lignes.map((l) => [l.compte, l]));
    expect(parCompte.get(COMPTE_CLIENTS)?.debitCentimes).toBe(112_000);
    expect(parCompte.get(COMPTE_VENTES)?.creditCentimes).toBe(100_000);
    expect(parCompte.get(COMPTE_TVA_COLLECTEE)?.creditCentimes).toBe(10_000);
    expect(parCompte.get(COMPTE_TAXE_SEJOUR)?.creditCentimes).toBe(2_000);
  });

  it("omets les lignes de TVA ou taxe nulles", () => {
    const lignes = versLignesJournalFacture(
      facture({ tvaCentimes: 0, taxeSejourCentimes: 0, montantTtcCentimes: 100_000 }),
    );
    const comptes = lignes.map((l) => l.compte);
    expect(comptes).not.toContain(COMPTE_TVA_COLLECTEE);
    expect(comptes).not.toContain(COMPTE_TAXE_SEJOUR);
    expect(comptes).toContain(COMPTE_VENTES);
  });

  it("une facture annulée ne produit aucune ligne", () => {
    expect(versLignesJournalFacture(facture({ statut: "annulee" }))).toEqual([]);
  });

  it("une facture brouillon ne produit aucune ligne", () => {
    expect(versLignesJournalFacture(facture({ statut: "brouillon" }))).toEqual([]);
  });
});

describe("versLigneJournalPaiement (T512)", () => {
  it("débite la trésorerie et crédite les clients", () => {
    const lignes = versLigneJournalPaiement({
      ref: "pay-1",
      datePaiement: "2026-03-20",
      montantCentimes: 50_000,
      mode: "cb",
    });
    expect(lignes).toHaveLength(2);
    const debit = lignes.find((l) => l.debitCentimes > 0);
    const credit = lignes.find((l) => l.creditCentimes > 0);
    expect(debit?.compte).toBe(COMPTE_BANQUE);
    expect(credit?.compte).toBe(COMPTE_CLIENTS);
    expect(debit?.debitCentimes).toBe(credit?.creditCentimes);
  });

  it("ignore un paiement de montant nul ou négatif", () => {
    expect(
      versLigneJournalPaiement({
        ref: "pay-0",
        datePaiement: "2026-03-20",
        montantCentimes: 0,
        mode: "cb",
      }),
    ).toEqual([]);
  });

  it("inverse l'écriture pour un remboursement", () => {
    const lignes = versLigneJournalPaiement({
      ref: "remb-1",
      datePaiement: "2026-03-25",
      montantCentimes: 30_000,
      mode: "cb",
      type: "remboursement",
    });
    const debit = lignes.find((l) => l.debitCentimes > 0);
    const credit = lignes.find((l) => l.creditCentimes > 0);
    expect(debit?.compte).toBe(COMPTE_CLIENTS);
    expect(debit?.debitCentimes).toBe(30_000);
    expect(credit?.compte).toBe(COMPTE_BANQUE);
    expect(credit?.creditCentimes).toBe(30_000);
  });
});

describe("construireJournalComptable (T512)", () => {
  it("combine ventes et trésorerie, triées par date puis pièce puis compte", () => {
    const journal = construireJournalComptable({
      factures: [
        facture({ numero: "FAC-B", dateEmission: "2026-03-20" }),
        facture({ numero: "FAC-A", dateEmission: "2026-03-10" }),
      ],
      paiements: [
        {
          ref: "pay-1",
          datePaiement: "2026-03-01",
          montantCentimes: 5_000,
          mode: "especes",
        },
      ],
    });
    const dates = journal.map((l) => l.date);
    expect(dates).toEqual([...dates].sort());
    // La pièce la plus ancienne est le paiement du 01/03. À date et pièce
    // égales, le tri par compte place les clients (411000) avant la caisse.
    expect(journal[0]?.date).toBe("2026-03-01");
    expect(journal[0]?.piece).toBe("pay-1");
    expect(journal[0]?.compte).toBe(COMPTE_CLIENTS);
    const caisse = journal.find((ligne) => ligne.compte === COMPTE_CAISSE);
    expect(caisse?.debitCentimes).toBe(5_000);
  });

  it("retourne un tableau vide sans facture ni paiement", () => {
    expect(construireJournalComptable({ factures: [], paiements: [] })).toEqual([]);
  });

  it("chaque pièce est équilibrée (total débits = total crédits)", () => {
    const journal = construireJournalComptable({
      factures: [facture()],
      paiements: [
        {
          ref: "pay-1",
          datePaiement: "2026-03-20",
          montantCentimes: 112_000,
          mode: "virement",
        },
      ],
    });
    const debit = journal.reduce((s, l) => s + l.debitCentimes, 0);
    const credit = journal.reduce((s, l) => s + l.creditCentimes, 0);
    expect(debit).toBe(credit);
  });
});

describe("paiement crypto — frais absents ou txid inconnu", () => {
  const base = {
    ref: "PAY-CRYPTO-2",
    datePaiement: "2026-03-15",
    montantCentimes: 50_000,
    mode: "crypto" as const,
    fournisseur: "btcpay" as const,
    crypto: {
      fournisseur: "btcpay" as const,
      actif: "BTC" as const,
      reseau: "bitcoin" as const,
      montantCrypto: "0.0005",
      tauxEur: "100000",
      dateTaux: "2026-03-15",
      sourceTaux: "btcpay",
      txid: null,
      adresse: null,
      confirmations: 2,
      statut: "confirme" as const,
      fraisReseauCentimes: 0,
    },
  };

  it("n'ajoute pas de ligne de frais à zéro", () => {
    const lignes = versLigneJournalPaiement(base);
    expect(lignes.some((l) => l.compte === COMPTE_FRAIS_CRYPTO)).toBe(false);
  });

  it("ajoute les frais avec un libellé sans txid", () => {
    const lignes = versLigneJournalPaiement({
      ...base,
      crypto: { ...base.crypto, fraisReseauCentimes: 100 },
    });
    const frais = lignes.find((l) => l.compte === COMPTE_FRAIS_CRYPTO);
    expect(frais?.debitCentimes).toBe(100);
    expect(frais?.libelle).toContain("Frais réseau crypto · ");
  });
});
