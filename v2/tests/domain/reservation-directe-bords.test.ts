import { describe, expect, it } from "vitest";
import { devisDirect, referenceDirecte } from "@/domain/reservation-directe";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Réservation directe — refus et suppléments (couverture 100 %, FR-030).
 */

const TARIFS = [
  { date: "2026-07-01", prixCentimes: 10_000 },
  { date: "2026-07-02", prixCentimes: 10_000 },
];

describe("devisDirect — refus", () => {
  it("refuse des dates invalides", () => {
    expect(() => devisDirect("2026-07-02", "2026-07-01", TARIFS)).toThrow(
      ErreurMetier,
    );
  });

  it("refuse un séjour de plus de 60 nuits", () => {
    expect(() =>
      devisDirect("2026-07-01", "2026-09-30", TARIFS),
    ).toThrow(ErreurMetier);
  });

  it("refuse un nombre de voyageurs hors bornes", () => {
    expect(() =>
      devisDirect("2026-07-01", "2026-07-03", TARIFS, { voyageurs: 0 }),
    ).toThrow(ErreurMetier);
    expect(() =>
      devisDirect("2026-07-01", "2026-07-03", TARIFS, { voyageurs: 21 }),
    ).toThrow(ErreurMetier);
  });

  it("refuse un nombre de personnes incluses invalide", () => {
    expect(() =>
      devisDirect("2026-07-01", "2026-07-03", TARIFS, {
        personnesIncluses: -1,
      }),
    ).toThrow(ErreurMetier);
  });

  it("refuse un tarif invalide", () => {
    expect(() =>
      devisDirect("2026-07-01", "2026-07-03", [
        { date: "2026-07-01", prixCentimes: -1 },
      ]),
    ).toThrow(ErreurMetier);
    expect(() =>
      devisDirect("2026-07-01", "2026-07-03", [
        { date: "2026-07-01", prixCentimes: 1000, prixParPersonneCentimes: -1 },
      ]),
    ).toThrow(ErreurMetier);
    expect(() =>
      devisDirect("2026-07-01", "2026-07-03", [
        { date: "2026-07-01", prixCentimes: 1000, personnesIncluses: 21 },
      ]),
    ).toThrow(ErreurMetier);
  });

  it("signale les nuits sans tarif, tronquées à cinq", () => {
    expect(() =>
      devisDirect("2026-07-01", "2026-07-09", []),
    ).toThrow(/Aucun tarif pour : 2026-07-01/);
    expect(() =>
      devisDirect("2026-07-01", "2026-07-09", []),
    ).toThrow(/…/);
  });
});

describe("devisDirect — suppléments", () => {
  it("applique le supplément par personne au-delà des incluses", () => {
    const devis = devisDirect(
      "2026-07-01",
      "2026-07-03",
      [
        {
          date: "2026-07-01",
          prixCentimes: 10_000,
          prixParPersonneCentimes: 1500,
          personnesIncluses: 2,
        },
        {
          date: "2026-07-02",
          prixCentimes: 10_000,
          prixParPersonneCentimes: 1500,
        },
      ],
      { voyageurs: 4, personnesIncluses: 2 },
    );
    expect(devis.supplementPersonnesCentimes).toBe(6000);
    expect(devis.totalCentimes).toBe(26_000);
  });

  it("ignore le supplément si le tarif n'en déclare pas", () => {
    const devis = devisDirect("2026-07-01", "2026-07-03", TARIFS, {
      voyageurs: 5,
    });
    expect(devis.supplementPersonnesCentimes).toBe(0);
  });

  it("applique le supplément sans personnes incluses déclarées par nuit", () => {
    const devis = devisDirect(
      "2026-07-01",
      "2026-07-02",
      [
        {
          date: "2026-07-01",
          prixCentimes: 10_000,
          prixParPersonneCentimes: 1000,
        },
      ],
      { voyageurs: 3 },
    );
    expect(devis.supplementPersonnesCentimes).toBe(1000);
  });
});

describe("referenceDirecte", () => {
  it("nettoie et tronque l'aléatoire fourni", () => {
    expect(referenceDirecte("abc-123-def-456-xyz")).toBe("DIR-ABC123DEF456");
  });
});
