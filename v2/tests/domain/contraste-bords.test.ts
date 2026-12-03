import { describe, expect, it } from "vitest";
import {
  couleurHexValide,
  couleurSurAccent,
  contraste,
  luminanceRelative,
  melangerCouleur,
} from "@/domain/apparence/contraste";

/**
 * Contraste — branches de bord (couverture 100 %).
 */
describe("apparence/contraste : bords", () => {
  it("valide un hexadécimal à six chiffres", () => {
    expect(couleurHexValide("#3366cc")).toBe(true);
    expect(couleurHexValide("#ABC")).toBe(false);
    expect(couleurHexValide("3366cc")).toBe(false);
  });

  it("mélange deux couleurs selon la part de la cible", () => {
    expect(melangerCouleur("#000000", "#ffffff", 0)).toBe("#000000");
    expect(melangerCouleur("#000000", "#ffffff", 1)).toBe("#ffffff");
    expect(melangerCouleur("#000000", "#ffffff", 0.5)).toBe("#808080");
  });

  it("calcule une luminance relative et un contraste", () => {
    expect(luminanceRelative("#000000")).toBeCloseTo(0, 5);
    expect(luminanceRelative("#ffffff")).toBeCloseTo(1, 5);
    expect(contraste("#000000", "#ffffff")).toBeCloseTo(21, 1);
  });

  it("choisit un texte clair sur un accent sombre et sombre sur un accent clair", () => {
    expect(couleurSurAccent("#000000")).toBe("#ffffff");
    expect(couleurSurAccent("#ffffff")).toBe("#0b0e14");
  });
});
