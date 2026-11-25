import { describe, expect, it } from "vitest";
import { ErreurMetier } from "@/domain/erreurs";
import { couleurZoneValide, validerZone } from "@/domain/zone";

describe("couleurZoneValide", () => {
  it("accepte un hexadécimal à six chiffres", () => {
    expect(couleurZoneValide("#2563eb")).toBe(true);
    expect(couleurZoneValide("#ABCDEF")).toBe(true);
  });

  it("refuse les autres formats", () => {
    expect(couleurZoneValide("2563eb")).toBe(false);
    expect(couleurZoneValide("#fff")).toBe(false);
    expect(couleurZoneValide("bleu")).toBe(false);
  });
});

describe("validerZone", () => {
  const base = { tenantId: "t1", nom: "Centre-ville" };

  it("accepte une zone minimale", () => {
    expect(() => validerZone(base)).not.toThrow();
  });

  it("refuse un nom trop court ou trop long", () => {
    expect(() => validerZone({ ...base, nom: "A" })).toThrow(ErreurMetier);
    expect(() => validerZone({ ...base, nom: "A".repeat(81) })).toThrow(
      ErreurMetier,
    );
  });

  it("refuse une couleur mal formée", () => {
    expect(() => validerZone({ ...base, couleur: "bleu" })).toThrow(ErreurMetier);
  });

  it("refuse une description de plus de 500 caractères", () => {
    expect(() =>
      validerZone({ ...base, description: "a".repeat(501) }),
    ).toThrow(ErreurMetier);
  });

  it("accepte couleur et description valides", () => {
    expect(() =>
      validerZone({ ...base, couleur: "#0f766e", description: "Secteur nord." }),
    ).not.toThrow();
  });
});
