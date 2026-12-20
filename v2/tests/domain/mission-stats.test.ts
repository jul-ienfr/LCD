import { describe, expect, it } from "vitest";
import { resumerMissions } from "@/domain/mission-stats";

const base = {
  dureePrevueMinutes: null,
  debutReel: null,
  finReelle: null,
};

describe("résumé des missions", () => {
  it("compte les statuts, les types, les preuves et les durées", () => {
    const resume = resumerMissions([
      {
        ...base,
        type: "menage",
        statut: "terminee",
        preuveStatut: "validee",
        debutReel: new Date("2026-12-01T10:00:00Z"),
        finReelle: new Date("2026-12-01T10:30:00Z"),
      },
      {
        ...base,
        type: "menage",
        statut: "terminee",
        preuveStatut: "refusee",
        debutReel: new Date("2026-12-01T10:00:00Z"),
        finReelle: new Date("2026-12-01T11:00:00Z"),
      },
      {
        ...base,
        type: "maintenance",
        statut: "planifiee",
        preuveStatut: "a_soumettre",
      },
      {
        ...base,
        type: "maintenance",
        statut: "en_cours",
        preuveStatut: "soumise",
      },
      {
        ...base,
        type: "accueil",
        statut: "annulee",
        preuveStatut: "a_soumettre",
      },
    ]);

    expect(resume).toMatchObject({
      total: 5,
      planifiees: 1,
      enCours: 1,
      terminees: 2,
      annulees: 1,
      preuves: {
        aSoumettre: 2,
        enAttente: 1,
        validees: 1,
        refusees: 1,
        tauxRefus: 0.5,
      },
    });
    expect(resume.parType).toEqual([
      { type: "menage", total: 2, terminees: 2 },
      { type: "maintenance", total: 2, terminees: 0 },
      { type: "accueil", total: 1, terminees: 0 },
    ]);
    expect(resume.dureeMoyenneMinutes).toBe(45);
    // Durée prévue par défaut d'un ménage : 120 min.
    expect(resume.ecartMoyenMinutes).toBe(-75);
  });

  it("renvoie des moyennes nulles sans pointage complet", () => {
    const resume = resumerMissions([
      { ...base, type: "menage", statut: "planifiee", preuveStatut: "a_soumettre" },
    ]);
    expect(resume.dureeMoyenneMinutes).toBeNull();
    expect(resume.ecartMoyenMinutes).toBeNull();
    expect(resume.preuves.tauxRefus).toBeNull();
  });
});