import { describe, expect, it } from "vitest";
import { analyserMenagesArrivees, type Menage } from "@/domain/menage";

function menage(
  id: string,
  date: string,
  reservationId: string | null,
  statut: "planifie" | "fait",
  taches: boolean[],
): Menage {
  return {
    id,
    tenantId: "t1",
    logementId: "log-1",
    reservationId,
    ref: `MEN-${id}`,
    date,
    statut,
    notes: "",
    score: null,
    coutCentimes: null,
    dureeMinutes: null,
    taches: taches.map((fait, index) => ({
      piece: "Séjour",
      libelle: `Tâche ${index + 1}`,
      fait,
    })),
    createdAt: new Date("2026-12-01T00:00:00Z"),
    updatedAt: new Date("2026-12-01T00:00:00Z"),
  };
}

describe("ménages vs arrivées", () => {
  it("distingue avant, jour d’arrivée, après et sans réservation", () => {
    const arrivees = new Map([
      ["r1", "2026-12-10"],
      ["r2", "2026-12-12"],
      ["r3", "2026-12-15"],
    ]);
    const resume = analyserMenagesArrivees(
      [
        menage("m1", "2026-12-09", "r1", "fait", [true, true]),
        menage("m2", "2026-12-12", "r2", "fait", [true, false]),
        menage("m3", "2026-12-16", "r3", "planifie", [false, false]),
        menage("m4", "2026-12-11", null, "fait", [true]),
      ],
      arrivees,
    );

    expect(resume).toMatchObject({
      total: 4,
      avecReservation: 3,
      avant: 1,
      jour: 1,
      apres: 1,
      sansReservation: 1,
      tauxRetard: 1 / 3,
    });
    expect(resume.lignes.map((ligne) => ligne.position)).toEqual([
      "avant",
      "jour",
      "apres",
      "sans",
    ]);
  });

  it("ne compte comme checklist complète qu’un ménage fait et tout coché", () => {
    const resume = analyserMenagesArrivees(
      [
        menage("m1", "2026-12-09", null, "fait", [true, true]),
        menage("m2", "2026-12-10", null, "fait", [true, false]),
        menage("m3", "2026-12-11", null, "planifie", [true, true]),
      ],
      new Map(),
    );

    expect(resume.tauxChecklistComplete).toBe(1 / 2);
    expect(resume.lignes[0]?.checklistComplete).toBe(true);
    expect(resume.lignes[1]?.checklistComplete).toBe(false);
    expect(resume.lignes[2]?.checklistComplete).toBe(false);
  });

  it("renvoie des taux nuls sans ménage concerné", () => {
    const resume = analyserMenagesArrivees([], new Map());
    expect(resume).toMatchObject({
      total: 0,
      tauxChecklistComplete: null,
      tauxRetard: null,
    });
  });
});
describe("ménages vs arrivées — réservation sans date connue", () => {
  it("classe sans arrivée un ménage dont la réservation est absente de la carte", () => {
    const resume = analyserMenagesArrivees(
      [menage("m5", "2026-12-12", "r-inconnu", "fait", [true])],
      new Map(),
    );
    expect(resume.lignes[0]?.position).toBe("sans");
  });
});
