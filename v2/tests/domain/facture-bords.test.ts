import { describe, expect, it } from "vitest";
import { totalLigne, totauxFacture } from "@/domain/facture";

/**
 * Facture — refus de calcul (couverture 100 %, FR-030).
 */

describe("totalLigne — refus", () => {
  it("refuse un prix unitaire négatif ou non entier", () => {
    expect(() => totalLigne(1, -1)).toThrow("prix unitaire");
    expect(() => totalLigne(1, 1.5)).toThrow("prix unitaire");
  });
});

describe("totauxFacture — refus", () => {
  const lignes = [{ totalCentimes: 100 }];

  it("refuse un total de ligne invalide", () => {
    expect(() => totauxFacture([{ totalCentimes: -1 }], 0, 0)).toThrow(
      "Total de ligne invalide.",
    );
    expect(() => totauxFacture([{ totalCentimes: 1.5 }], 0, 0)).toThrow(
      "Total de ligne invalide.",
    );
  });

  it("refuse une TVA invalide", () => {
    expect(() => totauxFacture(lignes, -1, 0)).toThrow("TVA invalide.");
    expect(() => totauxFacture(lignes, 1.5, 0)).toThrow("TVA invalide.");
  });

  it("refuse une taxe de séjour invalide", () => {
    expect(() => totauxFacture(lignes, 0, -1)).toThrow(
      "Taxe de séjour invalide.",
    );
    expect(() => totauxFacture(lignes, 0, 1.5)).toThrow(
      "Taxe de séjour invalide.",
    );
  });
});
