import { describe, expect, it } from "vitest";
import { montantCommission } from "@/domain/commission";
import {
  agregerProjectionNet,
  indicateursRendement,
} from "@/domain/proprietaire-stats";

describe("indicateurs de rendement propriétaire", () => {
  it("calcule le net, le rendement, le net par nuit et la vacance", () => {
    expect(
      indicateursRendement({
        caCentimes: 200_000,
        commissionCentimes: 40_000,
        chargesCentimes: 10_000,
        nuitsVendues: 20,
        nuitsDisponibles: 25,
      }),
    ).toEqual({
      netCentimes: 150_000,
      rendementNet: 0.75,
      netParNuitCentimes: 7_500,
      tauxOccupation: 0.8,
      tauxVacance: expect.closeTo(0.2, 10),
    });
  });

  it("ne divise pas par zéro et accepte un net négatif", () => {
    expect(
      indicateursRendement({
        caCentimes: 0,
        commissionCentimes: 0,
        chargesCentimes: 10_000,
        nuitsVendues: 0,
        nuitsDisponibles: 30,
      }),
    ).toEqual({
      netCentimes: -10_000,
      rendementNet: null,
      netParNuitCentimes: null,
      tauxOccupation: 0,
      tauxVacance: 1,
    });
  });

  it("renvoie une occupation nulle (et non zéro) sans nuits disponibles", () => {
    expect(
      indicateursRendement({
        caCentimes: 50_000,
        commissionCentimes: 10_000,
        chargesCentimes: 0,
        nuitsVendues: 0,
        nuitsDisponibles: 0,
      }).tauxOccupation,
    ).toBeNull();
  });
});

describe("projection du net propriétaire", () => {
  it("applique le taux de chaque logement et somme par mois", () => {
    const projection = agregerProjectionNet(
      [
        {
          commissionBp: 2_000,
          chargesMensuellesCentimes: 5_000,
          mois: [
            { mois: "2027-01", caTotalCentimes: 100_000 },
            { mois: "2027-02", caTotalCentimes: 50_000 },
          ],
        },
        {
          commissionBp: 1_000,
          chargesMensuellesCentimes: 3_000,
          mois: [
            { mois: "2027-01", caTotalCentimes: 200_000 },
            { mois: "2027-02", caTotalCentimes: 0 },
          ],
        },
      ],
      montantCommission,
    );

    expect(projection).toEqual([
      {
        mois: "2027-01",
        caTotalCentimes: 300_000,
        commissionCentimes: 40_000,
        chargesCentimes: 8_000,
        netCentimes: 252_000,
      },
      {
        mois: "2027-02",
        caTotalCentimes: 50_000,
        commissionCentimes: 10_000,
        chargesCentimes: 8_000,
        netCentimes: 32_000,
      },
    ]);
  });

  it("renvoie une liste vide sans logement", () => {
    expect(agregerProjectionNet([], montantCommission)).toEqual([]);
  });
});