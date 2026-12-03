import { describe, expect, it } from "vitest";
import {
  construireVueMultiBiens,
  validerDeplacement,
} from "@/domain/planning-vue";

/**
 * Planning multi-biens — branches de bord (couverture 100 %).
 */
describe("planning-vue : bords", () => {
  it("trie deux séjours de même début par référence", () => {
    const lignes = construireVueMultiBiens(
      "2026-12",
      [{ id: "log-1", nom: "Santa", code: "SS" }],
      [
        {
          id: "r-b",
          logementId: "log-1",
          ref: "REF-B",
          debut: "2026-12-05",
          fin: "2026-12-08",
          statut: "confirmee",
        },
        {
          id: "r-a",
          logementId: "log-1",
          ref: "REF-A",
          debut: "2026-12-05",
          fin: "2026-12-07",
          statut: "confirmee",
        },
      ],
      [],
    );
    const cellule = lignes[0]!.cellules.find((c) => c.date === "2026-12-05")!;
    expect(cellule.reservations.map((r) => r.ref)).toEqual(["REF-A", "REF-B"]);
  });

  it("refuse un déplacement dont la nouvelle fin devient invalide", () => {
    // Le séjour fait 10 nuits ; déplacé au 31 décembre 9999, la fin calculée
    // dépasse l'an 9999 et n'est plus une date ISO à quatre chiffres.
    const resultat = validerDeplacement({
      reservation: {
        id: "r-1",
        logementId: "log-1",
        debut: "2026-12-01",
        fin: "2026-12-11",
      },
      nouveauDebut: "9999-12-31",
      reservations: [
        {
          id: "r-1",
          logementId: "log-1",
          ref: "R-1",
          debut: "2026-12-01",
          fin: "2026-12-11",
          statut: "confirmee",
        },
      ],
      blocages: [],
    });
    expect(resultat.ok).toBe(false);
    expect(resultat.motif).toBe("dates_invalides");
  });
});