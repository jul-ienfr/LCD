import { describe, expect, it } from "vitest";
import {
  calculerPrevisionsRevenus,
  type ReservationPrevision,
} from "@/domain/previsions-revenus";

/**
 * Prévisions de revenus — refus et cas limites (couverture 100 %, FR-030).
 */

function resa(
  debut: string,
  fin: string,
  montantCentimes: number,
  statut = "confirmee",
): ReservationPrevision {
  return { logementId: "log-1", debut, fin, statut, montantCentimes };
}

const base = {
  moisDebut: "2026-11",
  horizonMois: 3,
  nombreLogements: 1,
} as const;

describe("calculerPrevisionsRevenus — refus", () => {
  it("refuse un mois de départ invalide", () => {
    expect(() =>
      calculerPrevisionsRevenus({ ...base, moisDebut: "2026-13", reservations: [] }),
    ).toThrow("Mois de départ invalide");
  });

  it("refuse un horizon hors bornes", () => {
    expect(() =>
      calculerPrevisionsRevenus({ ...base, horizonMois: 0, reservations: [] }),
    ).toThrow("Horizon invalide");
    expect(() =>
      calculerPrevisionsRevenus({ ...base, horizonMois: 1.5, reservations: [] }),
    ).toThrow("Horizon invalide");
  });

  it("refuse un nombre de logements invalide", () => {
    expect(() =>
      calculerPrevisionsRevenus({ ...base, nombreLogements: -1, reservations: [] }),
    ).toThrow("entier positif ou nul");
    expect(() =>
      calculerPrevisionsRevenus({ ...base, nombreLogements: 1.5, reservations: [] }),
    ).toThrow("entier positif ou nul");
  });

  it("refuse une date du jour invalide", () => {
    expect(() =>
      calculerPrevisionsRevenus({
        ...base,
        reservations: [],
        aujourdHui: "pas-une-date",
      }),
    ).toThrow("Date du jour invalide");
  });
});

describe("calculerPrevisionsRevenus — cas limites", () => {
  it("ignore les réservations invalides ou hors statut", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      reservations: [
        resa("2026-11-10", "2026-11-12", 10_000, "annulee"),
        resa("pas-date", "2026-11-12", 10_000),
        resa("2026-11-10", "2026-11-10", 10_000),
        resa("2026-11-10", "2026-11-12", 1.5),
      ],
    });
    expect(previsions.caTotalCentimes).toBe(0);
  });

  it("rapporte un rendement par nuit et par logement", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      aujourdHui: "2026-11-01",
      reservations: [resa("2026-11-10", "2026-11-13", 30_000)],
      historiqueUpsells: {
        sejours: 4,
        caUpsellsCentimes: 8_000,
        sejoursAvecUpsell: 2,
      },
    });
    expect(previsions.mois).toHaveLength(3);
    expect(previsions.revparCentimes).toBeGreaterThanOrEqual(0);
    expect(previsions.hypotheses.join(" ")).toContain("upsells");
  });

  it("calcule sans historique d'upsells", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      reservations: [resa("2026-11-10", "2026-11-13", 30_000)],
    });
    expect(previsions.caUpsellsCentimes).toBe(0);
  });

  it("gère un horizon avec mois partiellement écoulés", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      aujourdHui: "2026-12-15",
      reservations: [resa("2026-11-10", "2026-11-13", 30_000)],
    });
    expect(previsions.mois).toHaveLength(3);
  });

  it("gère zéro logement : taux et rendements à zéro", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      nombreLogements: 0,
      reservations: [resa("2026-11-10", "2026-11-13", 30_000)],
    });
    expect(previsions.mois[0]).toMatchObject({
      tauxOccupation: 0,
      revparCentimes: 0,
    });
  });

  it("accorde le pluriel des séjours d'historique au-delà d'un", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      reservations: [],
      historiqueUpsells: {
        sejours: 2,
        caUpsellsCentimes: 4000,
        sejoursAvecUpsell: 1,
      },
    });
    expect(previsions.hypotheses.join(" ")).toContain("2 séjours");
  });

  it("garde le singulier pour un seul séjour d'historique", () => {
    const previsions = calculerPrevisionsRevenus({
      ...base,
      reservations: [],
      historiqueUpsells: {
        sejours: 1,
        caUpsellsCentimes: 5000,
        sejoursAvecUpsell: 1,
      },
    });
    expect(previsions.hypotheses.join(" ")).toContain(
      "rendement moyen observé sur 1 séjour.",
    );
  });
});