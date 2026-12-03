import { describe, expect, it } from "vitest";
import {
  ABATTEMENTS_MICRO_BP,
  LIBELLES_REGIME_SIMULABLE,
  SEUILS_MICRO_CENTIMES,
  regimeSimulableValide,
  simulerFiscalite,
} from "@/domain/simulateur-fiscal";

describe("simulateur fiscal — bords", () => {
  it("expose les barèmes et libellés", () => {
    expect(Object.keys(SEUILS_MICRO_CENTIMES).sort()).toEqual([
      "micro_bic_classe",
      "micro_bic_non_classe",
    ]);
    expect(Object.keys(ABATTEMENTS_MICRO_BP).sort()).toEqual([
      "micro_bic_classe",
      "micro_bic_non_classe",
    ]);
    expect(Object.keys(LIBELLES_REGIME_SIMULABLE).sort()).toEqual([
      "micro_bic_classe",
      "micro_bic_non_classe",
    ]);
  });

  it("reconnaît un régime simulable et rejette les autres", () => {
    expect(regimeSimulableValide("micro_bic_classe")).toBe(true);
    expect(regimeSimulableValide("micro_bic_non_classe")).toBe(true);
    expect(regimeSimulableValide("reel")).toBe(false);
  });

  it("recommande « équivalent » quand les deux bases sont égales", () => {
    const resultat = simulerFiscalite({
      regime: "micro_bic_non_classe",
      recettesCentimes: 10_000,
      chargesCentimes: 3_000,
      amortissementsCentimes: 0,
    });
    expect(resultat.ecartBaseCentimes).toBe(0);
    expect(resultat.recommandation).toBe("equivalent");
  });
});
