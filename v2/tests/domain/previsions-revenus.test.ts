import { describe, expect, it } from "vitest";
import {
  HORIZON_MAX_MOIS,
  agregerHistoriqueUpsells,
  calculerPrevisionsRevenus,
  statutCompteEnPrevision,
  type ReservationPrevision,
} from "@/domain/previsions-revenus";

function resa(
  debut: string,
  fin: string,
  montantCentimes: number,
  statut = "confirmee",
  logementId = "log-1",
): ReservationPrevision {
  return { logementId, debut, fin, statut, montantCentimes };
}

const base = {
  moisDebut: "2026-11",
  horizonMois: 3,
  nombreLogements: 1,
} as const;

describe("statutCompteEnPrevision", () => {
  it("exclut brouillons et annulations", () => {
    expect(statutCompteEnPrevision("brouillon")).toBe(false);
    expect(statutCompteEnPrevision("annulee")).toBe(false);
    expect(statutCompteEnPrevision("confirmee")).toBe(true);
    expect(statutCompteEnPrevision("en_sejour")).toBe(true);
    expect(statutCompteEnPrevision("terminee")).toBe(true);
  });
});

describe("calculerPrevisionsRevenus", () => {
  it("produit un mois par élément d'horizon, même sans réservation", () => {
    const previsions = calculerPrevisionsRevenus({ ...base, reservations: [] });

    expect(previsions.mois.map((m) => m.mois)).toEqual([
      "2026-11",
      "2026-12",
      "2027-01",
    ]);
    expect(previsions.caTotalCentimes).toBe(0);
    expect(previsions.tauxOccupation).toBe(0);
    expect(previsions.nuitsDisponibles).toBe(30 + 31 + 31);
  });

  it("répartit le CA au prorata des nuits à cheval sur deux mois", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      horizonMois: 2,
      reservations: [resa("2026-11-29", "2026-12-03", 80_000)],
    });

    const novembre = previsions.mois[0]!;
    const decembre = previsions.mois[1]!;
    expect(novembre.nuitsReservees).toBe(2);
    expect(decembre.nuitsReservees).toBe(2);
    expect(novembre.caReserveCentimes).toBe(40_000);
    expect(decembre.caReserveCentimes).toBe(40_000);
    expect(previsions.caReserveCentimes).toBe(80_000);
  });

  it("ignore brouillons et annulations", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      reservations: [
        resa("2026-11-10", "2026-11-12", 20_000, "brouillon"),
        resa("2026-11-15", "2026-11-18", 30_000, "annulee"),
        resa("2026-11-20", "2026-11-22", 15_000),
      ],
    });
    expect(previsions.caReserveCentimes).toBe(15_000);
    expect(previsions.nuitsReservees).toBe(2);
  });

  it("calcule occupation, ADR et RevPAR", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      horizonMois: 1,
      reservations: [resa("2026-11-01", "2026-11-11", 100_000)],
    });
    const novembre = previsions.mois[0]!;

    expect(novembre.nuitsDisponibles).toBe(30);
    expect(novembre.nuitsReservees).toBe(10);
    expect(novembre.tauxOccupation).toBeCloseTo(10 / 30);
    expect(novembre.adrCentimes).toBe(10_000);
    expect(novembre.revparCentimes).toBe(Math.round(100_000 / 30));
  });

  it("multiplie la capacité par le nombre de logements", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      horizonMois: 1,
      nombreLogements: 3,
      reservations: [],
    });
    expect(previsions.nuitsDisponibles).toBe(90);
  });

  it("ne compte que les nuits futures dans le reste à vendre", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      horizonMois: 1,
      aujourdHui: "2026-11-21",
      reservations: [resa("2026-11-25", "2026-11-28", 30_000)],
    });
    const novembre = previsions.mois[0]!;

    // Du 21 novembre au 1er décembre : dix nuits vendables.
    expect(novembre.nuitsRestantes).toBe(10 - 3);
    expect(novembre.caPotentielCentimes).toBe(7 * 10_000);
  });

  it("retire les nuits bloquées du disponible et du reste à vendre", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      horizonMois: 1,
      aujourdHui: "2026-11-21",
      reservations: [],
      blocages: [
        { logementId: "log-1", debut: "2026-11-01", fin: "2026-11-06" },
        { logementId: "log-1", debut: "2026-11-24", fin: "2026-11-26" },
      ],
    });
    const novembre = previsions.mois[0]!;

    expect(novembre.nuitsDisponibles).toBe(30 - 5 - 2);
    // Fenêtre future : 21 novembre → 1er décembre, dix nuits, dont deux bloquées.
    expect(novembre.nuitsRestantes).toBe(10 - 2);
  });

  it("valorise les nuits libres au tarif moyen du mois", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      horizonMois: 1,
      aujourdHui: "2026-11-01",
      reservations: [resa("2026-11-01", "2026-11-06", 50_000)],
    });
    const novembre = previsions.mois[0]!;
    expect(novembre.nuitsRestantes).toBe(25);
    expect(novembre.caPotentielCentimes).toBe(25 * 10_000);
  });

  it("ne compte pas une réservation terminée avant l'horizon", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      reservations: [resa("2026-09-01", "2026-09-05", 40_000)],
    });
    expect(previsions.caReserveCentimes).toBe(0);
  });

  it("affiche un dépassement d'occupation en cas de chevauchement", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      horizonMois: 1,
      reservations: [
        resa("2026-11-01", "2026-11-30", 100_000),
        resa("2026-11-10", "2026-11-20", 50_000),
      ],
    });
    expect(previsions.mois[0]!.nuitsReservees).toBe(39);
    expect(previsions.mois[0]!.tauxOccupation).toBeCloseTo(39 / 30, 6);
  });

  it("projette les upsells au rendement moyen par séjour", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      horizonMois: 2,
      reservations: [
        resa("2026-11-05", "2026-11-08", 30_000),
        resa("2026-12-05", "2026-12-08", 30_000),
      ],
      historiqueUpsells: {
        sejours: 2,
        caUpsellsCentimes: 10_000,
        sejoursAvecUpsell: 1,
      },
    });

    expect(previsions.upsells.parSejourCentimes).toBe(5_000);
    expect(previsions.upsells.tauxAttache).toBe(0.5);
    expect(previsions.mois[0]!.caUpsellsCentimes).toBe(5_000);
    expect(previsions.mois[1]!.caUpsellsCentimes).toBe(5_000);
    expect(previsions.caTotalCentimes).toBe(70_000);
  });

  it("n'invente aucun upsell sans historique", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      horizonMois: 1,
      reservations: [resa("2026-11-05", "2026-11-08", 30_000)],
    });
    expect(previsions.upsells.parSejourCentimes).toBe(0);
    expect(previsions.caUpsellsCentimes).toBe(0);
    expect(previsions.hypotheses.join(" ")).toContain("Aucun historique");
  });

  it("expose les hypothèses de calcul", () => {
    const previsions = calculerPrevisionsRevenus({ ...base, reservations: [] });
    expect(previsions.hypotheses).toHaveLength(5);
    expect(
      previsions.hypotheses.some((hypothese) => hypothese.includes("prorata")),
    ).toBe(true);
  });

  it("refuse un mois de départ invalide", () => {
    expect(() =>
      calculerPrevisionsRevenus({
        ...base,
        moisDebut: "2026-13",
        reservations: [],
      }),
    ).toThrow(/Mois de départ invalide/);
  });

  it("refuse un horizon hors bornes", () => {
    expect(() =>
      calculerPrevisionsRevenus({
        ...base,
        horizonMois: 0,
        reservations: [],
      }),
    ).toThrow(/Horizon invalide/);
    expect(() =>
      calculerPrevisionsRevenus({
        ...base,
        horizonMois: HORIZON_MAX_MOIS + 1,
        reservations: [],
      }),
    ).toThrow(/Horizon invalide/);
  });

  it("refuse un nombre de logements négatif", () => {
    expect(() =>
      calculerPrevisionsRevenus({
        ...base,
        nombreLogements: -1,
        reservations: [],
      }),
    ).toThrow(/nombre de logements/);
  });

  it("ignore les lignes aux dates ou montants corrompus", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      horizonMois: 1,
      reservations: [
        resa("2026-11-10", "2026-11-10", 10_000),
        resa("pas-une-date", "2026-11-12", 10_000),
        { ...resa("2026-11-01", "2026-11-02", 10_000), montantCentimes: 1.5 },
      ],
    });
    expect(previsions.caReserveCentimes).toBe(0);
  });
});

describe("agregerHistoriqueUpsells", () => {
  it("additionne les commandes par réservation", () => {
    const historique = agregerHistoriqueUpsells(
      [
        { reservationId: "r1", montantCentimes: 2_000 },
        { reservationId: "r1", montantCentimes: 3_000 },
        { reservationId: "r2", montantCentimes: 1_000 },
      ],
      4,
    );
    expect(historique.caUpsellsCentimes).toBe(6_000);
    expect(historique.sejoursAvecUpsell).toBe(2);
    expect(historique.sejours).toBe(4);
  });

  it("ignore les montants nuls ou négatifs", () => {
    const historique = agregerHistoriqueUpsells(
      [
        { reservationId: "r1", montantCentimes: 0 },
        { reservationId: "r2", montantCentimes: -500 },
      ],
      2,
    );
    expect(historique.caUpsellsCentimes).toBe(0);
    expect(historique.sejoursAvecUpsell).toBe(0);
  });
});
