import { describe, expect, it } from "vitest";
import { nuitsSejour, sejourValide, sejoursSeChevauchent } from "@/domain/planning";

describe("planning — bords", () => {
  it("refuse des dates invalides pour le chevauchement", () => {
    expect(() =>
      sejoursSeChevauchent("2026-01-01", "pas-une-date", "2026-01-05", "2026-01-10"),
    ).toThrow(/Dates invalides/);
  });

  it("détecte un chevauchement partiel", () => {
    expect(
      sejoursSeChevauchent("2026-01-01", "2026-01-05", "2026-01-04", "2026-01-10"),
    ).toBe(true);
    expect(
      sejoursSeChevauchent("2026-01-01", "2026-01-05", "2026-01-05", "2026-01-10"),
    ).toBe(false);
  });

  it("valide un séjour strictement croissant", () => {
    expect(sejourValide("2026-01-01", "2026-01-05")).toBe(true);
    expect(sejourValide("2026-01-05", "2026-01-05")).toBe(false);
    expect(sejourValide("2026-01-01", "2026-01-05")).toBe(true);
  });

  it("refuse un séjour invalide pour le calcul des nuits", () => {
    expect(() => nuitsSejour("2026-01-05", "2026-01-01")).toThrow(
      /Séjour invalide/,
    );
  });

  it("calcule le nombre de nuits", () => {
    expect(nuitsSejour("2026-01-01", "2026-01-05")).toBe(4);
  });
});
