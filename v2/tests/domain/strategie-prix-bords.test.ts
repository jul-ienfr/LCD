import { describe, expect, it } from "vitest";
import {
  AJUSTEMENT_STRATEGIE_PRIX,
  DESCRIPTIONS_STRATEGIE_PRIX,
  LIBELLES_STRATEGIE_PRIX,
  STRATEGIES_PRIX,
  appliquerStrategiePrix,
  strategiePrixValide,
  strategieRecommandee,
} from "@/domain/strategie-prix";

/**
 * Stratégie de prix — domaine non encore testé (couverture 100 %).
 */
describe("stratégie de prix", () => {
  it("expose trois stratégies avec libellés, descriptions et ajustements", () => {
    expect(STRATEGIES_PRIX).toEqual(["remplissage", "equilibre", "revenu"]);
    for (const strategie of STRATEGIES_PRIX) {
      expect(LIBELLES_STRATEGIE_PRIX[strategie]).toBeTruthy();
      expect(DESCRIPTIONS_STRATEGIE_PRIX[strategie]).toBeTruthy();
      expect(typeof AJUSTEMENT_STRATEGIE_PRIX[strategie]).toBe("number");
    }
  });

  it("valide une stratégie connue et refuse le reste", () => {
    expect(strategiePrixValide("remplissage")).toBe(true);
    expect(strategiePrixValide("equilibre")).toBe(true);
    expect(strategiePrixValide("revenu")).toBe(true);
    expect(strategiePrixValide("luxe")).toBe(false);
    expect(strategiePrixValide("")).toBe(false);
  });

  it("applique -8 %, 0 % et +10 % en arrondissant au multiple de 5 €", () => {
    expect(appliquerStrategiePrix(10_000, "remplissage")).toBe(9_000); // 92 € → 90 €
    expect(appliquerStrategiePrix(10_000, "equilibre")).toBe(10_000);
    expect(appliquerStrategiePrix(10_000, "revenu")).toBe(11_000);
    // 12 300 → +10 % = 13 530 → arrondi au multiple de 500 centimes = 13 500.
    expect(appliquerStrategiePrix(12_300, "revenu")).toBe(13_500);
  });

  it("plancher de 10 € pour ne jamais produire un prix absurde", () => {
    expect(appliquerStrategiePrix(500, "remplissage")).toBe(1_000);
    expect(appliquerStrategiePrix(0, "remplissage")).toBe(1_000);
  });

  it("recommande selon le taux d'occupation", () => {
    expect(strategieRecommandee(0.2)).toBe("remplissage");
    expect(strategieRecommandee(0.45)).toBe("equilibre");
    expect(strategieRecommandee(0.6)).toBe("equilibre");
    expect(strategieRecommandee(0.8)).toBe("equilibre");
    expect(strategieRecommandee(0.81)).toBe("revenu");
  });
});
