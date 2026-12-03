import { describe, expect, it } from "vitest";
import {
  comparerRevPar,
  ecartCumuleDecisions,
} from "@/domain/performance-prix";

describe("performance-prix — bords", () => {
  it("gère un RevPAR avant nul sans diviser par zéro", () => {
    const comparaison = comparerRevPar(
      { jours: 30, nuitsVendues: 0, revenusCentimes: 0 },
      { jours: 30, nuitsVendues: 10, revenusCentimes: 100_000 },
    );
    expect(comparaison.comparable).toBe(true);
    expect(comparaison.ecartRevParCentimes).toBe(
      (comparaison.apres.revParCentimes ?? 0) - 0,
    );
    expect(comparaison.ecartRevParPourcent).toBeNull();
  });

  it("gère un RevPAR après nul (écart négatif à 100 %)", () => {
    const comparaison = comparerRevPar(
      { jours: 30, nuitsVendues: 10, revenusCentimes: 100_000 },
      { jours: 30, nuitsVendues: 0, revenusCentimes: 0 },
    );
    expect(comparaison.ecartRevParCentimes).toBeLessThan(0);
    expect(comparaison.ecartRevParPourcent).toBe(-100);
  });

  it("retourne un écart moyen nul sans décision exploitable", () => {
    const cumul = ecartCumuleDecisions([
      { prixActuelCentimes: null, prixAppliqueCentimes: 20_000 },
    ]);
    expect(cumul).toEqual({
      jours: 1,
      ecartCentimes: 0,
      ecartMoyenCentimes: null,
    });
  });
});
