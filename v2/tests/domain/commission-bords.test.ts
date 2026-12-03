import { describe, expect, it } from "vitest";
import { commissionBpValide, montantCommission } from "@/domain/commission";

/**
 * Commission — branche de bord (couverture 100 %).
 */
describe("commission : bords", () => {
  it("refuse une base non entière ou négative", () => {
    expect(() => montantCommission(-1, 2_000)).toThrow(
      "Base de commission invalide.",
    );
    expect(() => montantCommission(12.5, 2_000)).toThrow(
      "Base de commission invalide.",
    );
  });

  it("accepte les bornes 0 et 50 %", () => {
    expect(commissionBpValide(0)).toBe(true);
    expect(commissionBpValide(5_000)).toBe(true);
  });
});
