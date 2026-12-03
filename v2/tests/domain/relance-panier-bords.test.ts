import { describe, expect, it } from "vitest";
import { paniersARelancer } from "@/domain/relance-panier";

/**
 * Relance panier — domaine non encore testé (couverture 100 %).
 */
const MAINTENANT = new Date("2026-12-02T12:00:00.000Z");

function brouillon(partiel: {
  reservationId?: string;
  clientEmail?: string | null;
  createdAt?: Date;
} = {}) {
  return {
    reservationId: "resa-1",
    ref: "BRO-1",
    clientNom: "Dupont",
    clientEmail: "client@example.com" as string | null,
    debut: "2026-12-20",
    fin: "2026-12-22",
    montantCentimes: 30_000,
    createdAt: new Date("2026-12-01T12:00:00.000Z"),
    ...partiel,
  };
}

describe("relance panier", () => {
  it("sélectionne un panier ni trop récent ni trop vieux", () => {
    const candidats = paniersARelancer([brouillon()], {
      maintenant: MAINTENANT,
    });
    expect(candidats).toHaveLength(1);
    expect(candidats[0]!.heuresDepuisCreation).toBe(24);
  });

  it("ignore un panier sans email", () => {
    expect(
      paniersARelancer([brouillon({ clientEmail: null })], {
        maintenant: MAINTENANT,
      }),
    ).toHaveLength(0);
  });

  it("respecte les délais personnalisés et trie du plus récent au plus ancien", () => {
    const candidats = paniersARelancer(
      [
        brouillon({
          reservationId: "ancien",
          createdAt: new Date("2026-11-28T12:00:00.000Z"), // 96 h
        }),
        brouillon({
          reservationId: "recent",
          createdAt: new Date("2026-12-01T12:00:00.000Z"), // 24 h
        }),
        brouillon({
          reservationId: "trop-vieux",
          createdAt: new Date("2026-11-01T12:00:00.000Z"), // 744 h
        }),
        brouillon({
          reservationId: "trop-recent",
          createdAt: new Date("2026-12-02T11:00:00.000Z"), // 1 h
        }),
      ],
      { maintenant: MAINTENANT, delaiHeures: 12, delaiMaxHeures: 100 },
    );
    expect(candidats.map((c) => c.reservationId)).toEqual(["recent", "ancien"]);
  });

  it("utilise les délais par défaut (24 h à 168 h)", () => {
    const candidats = paniersARelancer(
      [
        brouillon({
          reservationId: "a-23h59",
          createdAt: new Date("2026-12-01T12:01:00.000Z"),
        }),
        brouillon({
          reservationId: "b-24h",
          createdAt: new Date("2026-12-01T12:00:00.000Z"),
        }),
        brouillon({
          reservationId: "c-168h",
          createdAt: new Date("2026-11-25T12:00:00.000Z"),
        }),
        brouillon({
          reservationId: "d-169h",
          createdAt: new Date("2026-11-25T11:00:00.000Z"),
        }),
      ],
      { maintenant: MAINTENANT },
    );
    expect(candidats.map((c) => c.reservationId)).toEqual(["b-24h", "c-168h"]);
  });
});
