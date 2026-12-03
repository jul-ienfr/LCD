import { describe, expect, it } from "vitest";
import {
  formaterTauxTva,
  montantTaxeSejour,
  montantTva,
} from "@/domain/fiscal";

/**
 * Fiscal — refus et formats (couverture 100 %, FR-030).
 */

describe("montantTva — refus", () => {
  it("refuse un montant HT invalide", () => {
    expect(() => montantTva(-1, 1000)).toThrow("Montant HT invalide.");
    expect(() => montantTva(10.5, 1000)).toThrow("Montant HT invalide.");
  });

  it("refuse un taux invalide", () => {
    expect(() => montantTva(10_000, 10_001)).toThrow("Taux de TVA invalide.");
    expect(() => montantTva(10_000, -1)).toThrow("Taux de TVA invalide.");
  });
});

describe("montantTaxeSejour — refus", () => {
  const base = {
    taxeSejourNuitPersonneCentimes: 100,
  };

  it("refuse un nombre de nuits invalide", () => {
    expect(() =>
      montantTaxeSejour({ ...base, nuits: -1, voyageurs: 2 }),
    ).toThrow("Nombre de nuits invalide.");
  });

  it("refuse un nombre de voyageurs invalide", () => {
    expect(() =>
      montantTaxeSejour({ ...base, nuits: 2, voyageurs: 1.5 }),
    ).toThrow("Nombre de voyageurs invalide.");
  });

  it("refuse une taxe invalide", () => {
    expect(() =>
      montantTaxeSejour({ ...base, nuits: 2, voyageurs: 2, taxeSejourNuitPersonneCentimes: -5 }),
    ).toThrow("Taxe de séjour invalide.");
  });

  it("refuse un plafond invalide", () => {
    expect(() =>
      montantTaxeSejour({
        ...base,
        nuits: 2,
        voyageurs: 2,
        taxeSejourPlafondCentimes: 1.5,
      }),
    ).toThrow("Plafond de taxe de séjour invalide.");
  });
});

describe("montantTaxeSejour — calcul", () => {
  it("plafonne la taxe par nuit et par personne", () => {
    expect(
      montantTaxeSejour({
        nuits: 3,
        voyageurs: 2,
        taxeSejourNuitPersonneCentimes: 500,
        taxeSejourPlafondCentimes: 200,
      }),
    ).toBe(1200);
  });
});

describe("formaterTauxTva", () => {
  it("formate avec deux décimales au plus", () => {
    expect(formaterTauxTva(1000)).toBe("10 %");
    expect(formaterTauxTva(550)).toBe("5,5 %");
  });
});
