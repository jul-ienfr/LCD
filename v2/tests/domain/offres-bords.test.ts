import { describe, expect, it } from "vitest";
import { bornerCa, simulerOffre } from "@/domain/offres";

describe("bornerCa — entrée non finie", () => {
  it("retombe sur 0 pour une valeur non finie", () => {
    expect(bornerCa(Number.NaN)).toBe(0);
    expect(bornerCa(Number.POSITIVE_INFINITY)).toBe(0);
  });

  it("arrondit et borne une valeur finie", () => {
    expect(bornerCa(12_345.6)).toBe(12_346);
  });
});

describe("offres — notes du calculateur", () => {
  it("affiche le plancher FULL quand la commission est sous 149 €", () => {
    expect(
      simulerOffre("FULL", { logements: 1, caMensuelCentimes: 50_000 }),
    ).toMatchObject({
      note: "Plancher de 149 €/mois appliqué ; ménage et consommables en sus.",
    });
  });

  it("affiche la commission FULL au-delà du plancher", () => {
    expect(
      simulerOffre("FULL", { logements: 1, caMensuelCentimes: 200_000 }),
    ).toMatchObject({
      note: "25 % du brut HT ; ménage et consommables en sus.",
    });
  });
});
