import { describe, expect, it } from "vitest";
import { calculerEconomieOta } from "@/domain/economie-ota";

describe("calculerEconomieOta", () => {
  it("compare commission OTA et abonnement sur un an", () => {
    const resultat = calculerEconomieOta({
      prixNuitCentimes: 12_000,
      nuitsParAn: 120,
      commissionBp: 1_500,
      abonnementMensuelCentimes: 14_900,
    });
    expect(resultat.caAnnuelCentimes).toBe(1_440_000);
    expect(resultat.commissionAnnuelleCentimes).toBe(216_000);
    expect(resultat.abonnementAnnuelCentimes).toBe(178_800);
    expect(resultat.economieAnnuelleCentimes).toBe(37_200);
  });

  it("signale un surcoût quand l'abonnement dépasse la commission", () => {
    const resultat = calculerEconomieOta({
      prixNuitCentimes: 8_000,
      nuitsParAn: 30,
      commissionBp: 1_500,
      abonnementMensuelCentimes: 14_900,
    });
    expect(resultat.economieAnnuelleCentimes).toBeLessThan(0);
  });

  it("borne les entrées hors limites", () => {
    const resultat = calculerEconomieOta({
      prixNuitCentimes: -10,
      nuitsParAn: 10_000,
      commissionBp: 90_000,
      abonnementMensuelCentimes: -1,
    });
    expect(resultat.caAnnuelCentimes).toBe(365);
    expect(resultat.commissionAnnuelleCentimes).toBeGreaterThan(0);
    expect(resultat.abonnementAnnuelCentimes).toBe(0);
  });

  it("accepte une commission nulle", () => {
    const resultat = calculerEconomieOta({
      prixNuitCentimes: 10_000,
      nuitsParAn: 100,
      commissionBp: 0,
      abonnementMensuelCentimes: 10_000,
    });
    expect(resultat.commissionAnnuelleCentimes).toBe(0);
    expect(resultat.economieAnnuelleCentimes).toBe(-120_000);
  });
});

describe("borne les valeurs non finies", () => {
  it("ramène une entrée NaN au minimum", () => {
    const resultat = calculerEconomieOta({
      prixNuitCentimes: Number.NaN,
      nuitsParAn: 120,
      commissionBp: 1_500,
      abonnementMensuelCentimes: 0,
    });
    expect(resultat.caAnnuelCentimes).toBe(120);
  });
});
