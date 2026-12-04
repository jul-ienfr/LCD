import { describe, expect, it } from "vitest";
import {
  calculerProlongation,
  politiqueDe,
  remiseBpDe,
  validerPolitique,
} from "@/domain/ha/politique-tarifaire";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Politique tarifaire HA — refus (couverture 100 %, spec 008).
 */

const RESERVATION = {
  debut: "2026-12-10",
  fin: "2026-12-13",
  montantCentimes: 90_000,
};

const GRILLE = new Map<string, number>([
  ["2026-12-13", 12_000],
  ["2026-12-14", 12_000],
]);

describe("politiqueDe — refus", () => {
  it("refuse une politique inconnue", () => {
    expect(() =>
      politiqueDe({ prolongationPolitique: "forfait" }),
    ).toThrow(ErreurMetier);
  });
});

describe("remiseBpDe — refus", () => {
  it("refuse une remise non entière ou négative", () => {
    expect(() =>
      remiseBpDe({ prolongationRemiseBp: 1.5 }),
    ).toThrow(ErreurMetier);
    expect(() =>
      remiseBpDe({ prolongationRemiseBp: -1 }),
    ).toThrow(ErreurMetier);
  });
});

describe("validerPolitique", () => {
  it("refuse une politique inconnue", () => {
    expect(() =>
      validerPolitique({ politique: "forfait", remiseBp: null }),
    ).toThrow(ErreurMetier);
  });

  it("refuse une remise hors bornes", () => {
    expect(() =>
      validerPolitique({ politique: "degressif", remiseBp: 6000 }),
    ).toThrow(ErreurMetier);
    expect(() =>
      validerPolitique({ politique: "degressif", remiseBp: 1.5 }),
    ).toThrow(ErreurMetier);
  });

  it("applique la remise par défaut quand elle est nulle", () => {
    expect(validerPolitique({ politique: "degressif", remiseBp: null })).toEqual({
      politique: "degressif",
      remiseBp: 1000,
    });
  });
});

describe("calculerProlongation — refus", () => {
  it("refuse un prix de grille invalide", () => {
    expect(() =>
      calculerProlongation({
        reservation: RESERVATION,
        nuitsSupplementaires: 1,
        prixGrille: new Map([["2026-12-13", -1]]),
      }),
    ).toThrow(ErreurMetier);
  });

  it("refuse « pleine_nuit » sans nuit d'origine calculable", () => {
    expect(() =>
      calculerProlongation({
        reservation: { debut: "2026-12-13", fin: "2026-12-13", montantCentimes: 0 },
        logement: { prolongationPolitique: "pleine_nuit" },
        nuitsSupplementaires: 1,
        prixGrille: new Map(),
      }),
    ).toThrow(ErreurMetier);
  });
});