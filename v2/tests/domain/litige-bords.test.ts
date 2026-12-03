import { describe, expect, it } from "vitest";
import { composerDossierLitige } from "@/domain/litige";

/**
 * Litige — branches de bord (couverture 100 %).
 */
const base = {
  facture: {
    numero: "FAC-2026-0001",
    dateEmission: "2026-11-20",
    montantTtcCentimes: 93_800,
    statut: "emise",
  },
  clientNom: "Dupont",
  sejour: null,
  motif: "Séjour non conforme",
  dateLitige: "2026-12-01",
  editeur: "LCD",
  montantContesteCentimes: 10_000,
};

describe("litige : bords", () => {
  it("accepte un paiement sans référence", () => {
    const dossier = composerDossierLitige({
      ...base,
      paiements: [
        {
          date: "2026-11-21",
          mode: "cb",
          montantCentimes: 10_000,
          reference: null,
        },
      ],
    });
    expect(dossier.montantContesteCentimes).toBe(10_000);
    expect(dossier.texte).toContain("cb");
    // Aucune ligne « Référence » de paiement n'est ajoutée.
    expect(dossier.texte).not.toContain("Référence : CB-1");
  });

  it("remplace un motif vide par un texte de repli", () => {
    const dossier = composerDossierLitige({
      ...base,
      paiements: [],
      motif: "   ",
    });
    expect(dossier.texte).toContain("Motif à compléter par l’hôte.");
  });

  it("reprend une référence de paiement quand elle existe", () => {
    const dossier = composerDossierLitige({
      ...base,
      paiements: [
        {
          date: "2026-11-21",
          mode: "cb",
          montantCentimes: 10_000,
          reference: "PAY-1",
        },
      ],
    });
    expect(dossier.texte).toContain("PAY-1");
  });
});
