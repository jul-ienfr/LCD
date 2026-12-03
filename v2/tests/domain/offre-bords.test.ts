import { describe, expect, it } from "vitest";
import { offreValide } from "@/domain/offre";

describe("offre — validations", () => {
  it("accepte une offre avec des notes dans la limite", () => {
    expect(
      offreValide({ titre: "Forfait FULL", montantCentimes: 0, notes: "" }),
    ).toBe(true);
    expect(
      offreValide({
        titre: "Forfait FULL",
        montantCentimes: 14_900,
        notes: "x".repeat(2_000),
      }),
    ).toBe(true);
    expect(
      offreValide({ titre: "Forfait FULL", montantCentimes: 0, notes: null }),
    ).toBe(true);
  });

  it("refuse des notes au-delà de 2 000 caractères", () => {
    expect(
      offreValide({
        titre: "Forfait FULL",
        montantCentimes: 14_900,
        notes: "x".repeat(2_001),
      }),
    ).toBe(false);
  });

  it("refuse un titre trop court ou trop long", () => {
    expect(offreValide({ titre: " ", montantCentimes: 100 })).toBe(false);
    expect(offreValide({ titre: "x".repeat(121), montantCentimes: 100 })).toBe(
      false,
    );
  });

  it("refuse un montant non entier", () => {
    expect(offreValide({ titre: "Forfait", montantCentimes: 1.5 })).toBe(false);
  });
});
