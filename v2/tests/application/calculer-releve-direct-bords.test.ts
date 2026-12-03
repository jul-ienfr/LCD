import { describe, expect, it } from "vitest";
import { calculerReleveDirect } from "@/application/calculer-releve-direct";
import type { DepenseImputable } from "@/domain/depense";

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

describe("calculerReleveDirect — bords", () => {
  it("traite un logement sans mandat : commission et charges nulles", () => {
    const resultat = calculerReleveDirect({
      logements: [
        { id: "log-1", nom: "Villa A" },
        { id: "log-2", nom: "Villa sans mandat" },
      ],
      reservations: [
        { logementId: "log-2", statut: "confirmee", montantCentimes: 40_000 },
      ],
      // Seul log-1 a un mandat : log-2 n'a ni commission ni charges de mandat.
      assignations: [
        {
          logementId: "log-1",
          userId: "prop-1",
          commissionBp: 2_000,
          chargesMensuellesCentimes: 5_000,
        },
      ],
      depenses: [],
      ...periode,
    });

    const sansMandat = resultat.lignes.find((l) => l.logement === "Villa sans mandat");
    expect(sansMandat).toMatchObject({
      caCentimes: 40_000,
      commissionCentimes: 0,
      chargesCentimes: 0,
      netCentimes: 40_000,
    });
    expect(resultat.totalCommissionCentimes).toBe(0);
  });

  it("déduplique plusieurs mandats du même logement pour un propriétaire", () => {
    const resultat = calculerReleveDirect({
      logements: [{ id: "log-1", nom: "Villa A" }],
      reservations: [],
      // Deux mandats identiques (même propriétaire, même logement) : le bien
      // n'est compté qu'une fois dans la répartition des dépenses communes.
      assignations: [
        {
          logementId: "log-1",
          userId: "prop-1",
          commissionBp: 2_000,
          chargesMensuellesCentimes: 0,
        },
        {
          logementId: "log-1",
          userId: "prop-1",
          commissionBp: 2_000,
          chargesMensuellesCentimes: 0,
        },
      ],
      depenses: [
        depense({
          imputation: "proprietaire",
          proprietaireId: "prop-1",
          montantCentimes: 5_000,
        }),
      ],
      ...periode,
    });

    // Une seule ligne : la charge propriétaire est comptée une seule fois.
    expect(resultat.lignes).toHaveLength(1);
    expect(resultat.lignes[0]?.chargesCentimes).toBe(5_000);
  });
});
