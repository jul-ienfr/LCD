import { describe, expect, it } from "vitest";
import {
  construireEcheancier,
  remboursementAnnulation,
  type PolitiqueAnnulation,
} from "@/domain/echeancier";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Échéancier — refus (couverture 100 %, FR-030).
 */

const ARRIVEE = new Date("2027-06-10T00:00:00Z");
const MAINTENANT = new Date("2026-12-01T00:00:00Z");

const BASE = {
  totalSejourCentimes: 100_000,
  arrivee: ARRIVEE,
  maintenant: MAINTENANT,
  acomptePourcent: 30,
  joursSoldeAvantArrivee: 30,
};

describe("construireEcheancier — refus", () => {
  it("refuse une caution négative ou non entière", () => {
    expect(() =>
      construireEcheancier({ ...BASE, cautionCentimes: -1 }),
    ).toThrow(ErreurMetier);
    expect(() =>
      construireEcheancier({ ...BASE, cautionCentimes: 1.5 }),
    ).toThrow(ErreurMetier);
  });
});

describe("remboursementAnnulation — refus", () => {
  const politique: PolitiqueAnnulation = {
    paliers: [{ joursAvantMin: 0, pourcentageRembourse: 50 }],
  };

  it("refuse un montant payé négatif ou non entier", () => {
    expect(() => remboursementAnnulation(-1, 10, politique)).toThrow(
      ErreurMetier,
    );
    expect(() => remboursementAnnulation(1.5, 10, politique)).toThrow(
      ErreurMetier,
    );
  });

  it("refuse un nombre de jours négatif ou non fini", () => {
    expect(() => remboursementAnnulation(1000, -1, politique)).toThrow(
      ErreurMetier,
    );
    expect(() =>
      remboursementAnnulation(1000, Number.POSITIVE_INFINITY, politique),
    ).toThrow(ErreurMetier);
  });

  it("ne rembourse rien sous le palier le plus souple", () => {
    const exigeante: PolitiqueAnnulation = {
      paliers: [{ joursAvantMin: 30, pourcentageRembourse: 100 }],
    };
    expect(remboursementAnnulation(1000, 10, exigeante)).toBe(0);
  });
});