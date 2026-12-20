import { describe, expect, it } from "vitest";
import { comparerPrixDirectOta } from "@/domain/comparateur-direct-ota";

describe("comparateur direct vs OTA", () => {
  it("calcule l'écart et le pourcentage", () => {
    const resultat = comparerPrixDirectOta(90_000, 100_000);
    expect(resultat.differenceCentimes).toBe(10_000);
    expect(resultat.pourcentage).toBe(10);
    expect(resultat.moinsCher).toBe("direct");
  });

  it("signale quand l'OTA est moins chère", () => {
    const resultat = comparerPrixDirectOta(110_000, 100_000);
    expect(resultat.differenceCentimes).toBe(-10_000);
    expect(resultat.pourcentage).toBe(-10);
    expect(resultat.moinsCher).toBe("ota");
  });

  it("gère l'égalité et les prix nuls", () => {
    expect(comparerPrixDirectOta(50_000, 50_000).moinsCher).toBe("egal");
    expect(comparerPrixDirectOta(0, 50_000)).toMatchObject({
      pourcentage: 0,
      moinsCher: "egal",
    });
  });
});
