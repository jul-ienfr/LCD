import { describe, expect, it } from "vitest";
import { nuitsEntre, prixSejour } from "@/domain/pricing";

/**
 * Prix de séjour — refus de paramètres (couverture 100 %, FR-030).
 */

const base = { prixNuitCentimes: 10_000, nuits: 2 };

describe("prixSejour — refus", () => {
  it("refuse un prix à la nuit négatif ou non entier", () => {
    expect(() => prixSejour({ ...base, prixNuitCentimes: -1 })).toThrow(
      "prixNuitCentimes",
    );
    expect(() => prixSejour({ ...base, prixNuitCentimes: 1.5 })).toThrow(
      "prixNuitCentimes",
    );
  });

  it("refuse un nombre de nuits invalide", () => {
    expect(() => prixSejour({ ...base, nuits: 0 })).toThrow("nuits");
    expect(() => prixSejour({ ...base, nuits: 1.5 })).toThrow("nuits");
  });

  it("refuse un extra, une taxe ou une remise invalides", () => {
    expect(() => prixSejour({ ...base, extrasCentimes: -1 })).toThrow(
      "extrasCentimes",
    );
    expect(() => prixSejour({ ...base, taxeSejourCentimes: 1.5 })).toThrow(
      "taxeSejourCentimes",
    );
    expect(() => prixSejour({ ...base, remiseCentimes: -1 })).toThrow(
      "remiseCentimes",
    );
  });
});

describe("nuitsEntre — date impossible", () => {
  it("refuse une date au format correct mais inexistante", () => {
    expect(() => nuitsEntre("2026-13-01", "2026-12-10")).toThrow(
      "Date invalide",
    );
  });
});

describe("prixSejour — calcul", () => {
  it("additionne nuits, extras, taxe puis déduit la remise", () => {
    expect(
      prixSejour({
        prixNuitCentimes: 10_000,
        nuits: 2,
        extrasCentimes: 500,
        taxeSejourCentimes: 300,
        remiseCentimes: 1000,
      }),
    ).toBe(19_800);
  });
});
