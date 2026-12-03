import { describe, expect, it } from "vitest";
import { validerBornesPrix } from "@/domain/recommandation-prix";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Recommandation de prix — branche de bord (couverture 100 %).
 */
describe("recommandation-prix : bords", () => {
  it("refuse des bornes au-dessus du plafond absolu", () => {
    expect(() =>
      validerBornesPrix({ minCentimes: 600_000, maxCentimes: 600_000 }),
    ).toThrow(ErreurMetier);
    expect(() =>
      validerBornesPrix({ minCentimes: 600_000, maxCentimes: 900_000 }),
    ).toThrow("Bornes de prix hors du cadre autorisé.");
  });
});
