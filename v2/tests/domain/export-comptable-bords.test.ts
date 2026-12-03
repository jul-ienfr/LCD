import { describe, expect, it } from "vitest";
import { construireJournalComptable } from "@/domain/export-comptable";

/**
 * Export comptable — branches de bord (couverture 100 %).
 */
describe("export-comptable : bords", () => {
  it("une écriture de vente sans montant HT ne crédite pas le compte ventes", () => {
    const lignes = construireJournalComptable({
      factures: [
        {
          id: "f-1",
          tenantId: "t-1",
          logementId: "l-1",
          reservationId: null,
          numero: "FAC-2026-0003",
          clientNom: "Client",
          clientEmail: null,
          dateEmission: "2026-03-15",
          echeance: null,
          montantHtCentimes: 0,
          tvaCentimes: 0,
          taxeSejourCentimes: 0,
          montantTtcCentimes: 0,
          statut: "emise",
          notes: null,
          lignes: [],
          createdAt: new Date("2026-03-15T10:00:00Z"),
          updatedAt: new Date("2026-03-15T10:00:00Z"),
        },
      ],
      paiements: [],
    });
    // Seule la ligne clients est produite : pas de crédit ventes à zéro.
    expect(lignes).toHaveLength(1);
    expect(lignes[0]!.compte).toBe("411000");
  });

  it("trie deux écritures de même date et de même pièce par compte", () => {
    const lignes = construireJournalComptable({
      factures: [],
      paiements: [
        {
          ref: "PAY-1",
          datePaiement: "2026-03-16",
          montantCentimes: 10_000,
          mode: "virement",
          libelle: "Virement",
        },
      ],
    });
    // Les deux lignes TRES partagent date et pièce : elles sont ordonnées par
    // compte (411000 avant 512000).
    expect(lignes.map((l) => l.compte)).toEqual(["411000", "512000"]);
  });

  it("trie deux écritures de même date par numéro de pièce", () => {
    const lignes = construireJournalComptable({
      factures: [],
      paiements: [
        {
          ref: "PAY-2",
          datePaiement: "2026-03-16",
          montantCentimes: 5_000,
          mode: "cb",
          libelle: null,
        },
        {
          ref: "PAY-1",
          datePaiement: "2026-03-16",
          montantCentimes: 10_000,
          mode: "virement",
          libelle: null,
        },
      ],
    });
    // Les pièces sont ordonnées : PAY-1 avant PAY-2.
    expect(lignes.map((l) => l.piece)).toEqual([
      "PAY-1",
      "PAY-1",
      "PAY-2",
      "PAY-2",
    ]);
  });
});
