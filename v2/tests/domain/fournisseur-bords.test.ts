import { describe, expect, it } from "vitest";
import {
  externalPropertyIdValide,
  fournisseurEcriture,
  recommandationPour,
} from "@/domain/fournisseur";

/**
 * Fournisseurs — bords du catalogue (couverture 100 %, FR-030).
 */

describe("recommandationPour", () => {
  it("borne les petits nombres au premier palier", () => {
    expect(recommandationPour(0).min).toBe(1);
    expect(recommandationPour(-5).principal).toBe("beds24");
  });

  it("arrondit vers le bas les nombres fractionnaires", () => {
    expect(recommandationPour(29.9).principal).toBe("beds24");
    expect(recommandationPour(30.1).principal).toBe("channex");
  });

  it("couvre chaque trou du catalogue par le dernier palier", () => {
    const derniere = recommandationPour(1000);
    expect(derniere.min).toBe(100);
    expect(derniere.max).toBeNull();
  });
});

describe("fournisseurEcriture", () => {
  it("n'autorise l'écriture que pour un mode complet", () => {
    expect(fournisseurEcriture("beds24")).toBe(true);
    expect(fournisseurEcriture("smoobu")).toBe(false);
  });
});

describe("externalPropertyIdValide", () => {
  it("accepte null, refuse un caractère de contrôle ou trop long", () => {
    expect(externalPropertyIdValide(null)).toBe(true);
    expect(externalPropertyIdValide("logement-123")).toBe(true);
    expect(externalPropertyIdValide("a".repeat(161))).toBe(false);
    expect(externalPropertyIdValide("ligne\nsuivante")).toBe(false);
  });
});