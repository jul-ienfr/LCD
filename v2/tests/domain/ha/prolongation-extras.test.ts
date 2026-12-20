/**
 * Extras et prolongation (spec 008, T024).
 *
 * Règle : une demande de départ tardif non facturée est remplacée par la
 * prolongation ; un départ tardif déjà facturé est déduit du montant des nuits
 * ajoutées, jamais facturé deux fois.
 */

import { describe, expect, it } from "vitest";

import { ajusterProlongationParExtras } from "@/domain/ha/prolongation-extras";

describe("ajusterProlongationParExtras", () => {
  it("ne touche à rien sans départ tardif", () => {
    expect(
      ajusterProlongationParExtras(25_000, [
        { id: "e1", type: "lit-bebe", statut: "validee", prixCentimes: 3_000 },
      ]),
    ).toEqual({
      montantAjouteCentimes: 25_000,
      creditDepartTardifCentimes: 0,
      extrasARefuser: [],
    });
  });

  it("remplace une demande de départ tardif non facturée", () => {
    expect(
      ajusterProlongationParExtras(25_000, [
        { id: "e1", type: "depart-tardif", statut: "demande", prixCentimes: 5_000 },
        { id: "e2", type: "depart-tardif", statut: "validee", prixCentimes: 4_000 },
      ]),
    ).toEqual({
      montantAjouteCentimes: 25_000,
      creditDepartTardifCentimes: 0,
      extrasARefuser: ["e1", "e2"],
    });
  });

  it("déduit un départ tardif facturé", () => {
    expect(
      ajusterProlongationParExtras(25_000, [
        { id: "e1", type: "depart-tardif", statut: "facturee", prixCentimes: 5_000 },
      ]),
    ).toEqual({
      montantAjouteCentimes: 20_000,
      creditDepartTardifCentimes: 5_000,
      extrasARefuser: [],
    });
  });

  it("ne rend jamais un montant négatif", () => {
    expect(
      ajusterProlongationParExtras(3_000, [
        { id: "e1", type: "depart-tardif", statut: "facturee", prixCentimes: 5_000 },
      ]).montantAjouteCentimes,
    ).toBe(0);
  });

  it("ignore un départ tardif déjà refusé", () => {
    expect(
      ajusterProlongationParExtras(25_000, [
        { id: "e1", type: "depart-tardif", statut: "refusee", prixCentimes: 5_000 },
      ]),
    ).toEqual({
      montantAjouteCentimes: 25_000,
      creditDepartTardifCentimes: 0,
      extrasARefuser: [],
    });
  });
});
