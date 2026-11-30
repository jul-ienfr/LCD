import { describe, expect, it } from "vitest";
import { calculerReleveDirect } from "@/application/calculer-releve-direct";
import type { DepenseImputable } from "@/domain/depense";

const logements = [
  { id: "log-1", nom: "Villa A" },
  { id: "log-2", nom: "Villa B" },
  { id: "log-autre", nom: "Villa d'un autre propriétaire" },
];
const assignations = [
  {
    logementId: "log-1",
    userId: "prop-1",
    commissionBp: 2_000,
    chargesMensuellesCentimes: 5_000,
  },
  {
    logementId: "log-2",
    userId: "prop-1",
    commissionBp: 1_500,
    chargesMensuellesCentimes: 0,
  },
  {
    logementId: "log-autre",
    userId: "prop-2",
    commissionBp: 2_000,
    chargesMensuellesCentimes: 0,
  },
];
const reservations = [
  { logementId: "log-1", statut: "confirmee", montantCentimes: 100_000 },
  { logementId: "log-1", statut: "annulee", montantCentimes: 80_000 },
  { logementId: "log-2", statut: "confirmee", montantCentimes: 50_000 },
];
const periode = { premierJour: "2026-03-01", dernierJour: "2026-03-31" };

function depense(partiel: Partial<DepenseImputable>): DepenseImputable {
  return {
    logementId: null,
    proprietaireId: null,
    imputation: "bien",
    montantCentimes: 1_000,
    dateDepense: "2026-03-04",
    ...partiel,
  };
}

describe("calculerReleveDirect (FR-048)", () => {
  it("reprend mandats et dépenses sans compter deux fois la charge propriétaire", () => {
    const resultat = calculerReleveDirect({
      logements: logements.slice(0, 2),
      reservations,
      assignations: assignations.slice(0, 2),
      depenses: [
        depense({ logementId: "log-1", montantCentimes: 1_000 }),
        depense({ logementId: "log-2", montantCentimes: 2_000 }),
        depense({
          imputation: "proprietaire",
          proprietaireId: "prop-1",
          montantCentimes: 5_000,
        }),
      ],
      ...periode,
    });

    expect(resultat.lignes[0]?.chargesCentimes).toBe(8_500);
    expect(resultat.lignes[1]?.chargesCentimes).toBe(4_500);
    expect(resultat.totalChargesCentimes).toBe(13_000);
    expect(resultat.totalNetCentimes).toBe(109_500);
  });

  it("isole les dépenses et les mandats de chaque propriétaire en vue staff", () => {
    const resultat = calculerReleveDirect({
      logements,
      reservations: [
        ...reservations,
        { logementId: "log-autre", statut: "confirmee", montantCentimes: 30_000 },
      ],
      assignations,
      depenses: [
        depense({
          imputation: "proprietaire",
          proprietaireId: "prop-1",
          montantCentimes: 3_001,
        }),
        depense({
          imputation: "proprietaire",
          proprietaireId: "prop-2",
          montantCentimes: 2_000,
        }),
        depense({ logementId: "log-autre", montantCentimes: 500 }),
      ],
      ...periode,
    });

    expect(resultat.lignes[0]?.chargesCentimes).toBe(6_501);
    expect(resultat.lignes[1]?.chargesCentimes).toBe(1_500);
    expect(resultat.lignes[2]?.chargesCentimes).toBe(2_500);
    expect(resultat.totalChargesCentimes).toBe(10_501);
  });

  it("ignore les dépenses hors période et les réservations d'un autre bien", () => {
    const resultat = calculerReleveDirect({
      logements: logements.slice(0, 1),
      reservations: [
        ...reservations,
        { logementId: "log-2", statut: "confirmee", montantCentimes: 999_999 },
      ],
      assignations: assignations.slice(0, 1),
      depenses: [
        depense({ logementId: "log-1", dateDepense: "2026-02-28" }),
        depense({ logementId: "log-1", dateDepense: "2026-04-01" }),
        depense({ logementId: "log-2", montantCentimes: 900_000 }),
      ],
      ...periode,
    });

    expect(resultat.totalCaCentimes).toBe(100_000);
    expect(resultat.totalChargesCentimes).toBe(5_000);
  });
});
