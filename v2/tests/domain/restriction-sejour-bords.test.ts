import { describe, expect, it } from "vitest";
import {
  datesPlage,
  decrireRestriction,
  motifSejourRefuse,
  restrictionVide,
  validerRestrictionSejour,
  type RestrictionSejour,
} from "@/domain/restriction-sejour";

/**
 * Restrictions de séjour — règles pures (couverture 100 %, FR-030).
 *
 * Complète `restriction-sejour.test.ts` (qui couvre `datesPlage`) : validation
 * des règles, motifs de refus et description lisible.
 */

function regle(overrides: Partial<RestrictionSejour> = {}): RestrictionSejour {
  return {
    id: "r1",
    tenantId: "t1",
    logementId: "l1",
    date: "2027-01-01",
    sejourMin: null,
    sejourMax: null,
    arriveeAutorisee: null,
    departAutorisee: null,
    stopSell: null,
    updatedAt: new Date(),
    ...overrides,
  };
}

describe("datesPlage — entrées refusées", () => {
  it("refuse une date de début ou de fin invalide", () => {
    expect(() => datesPlage("pas-une-date", "2027-01-03")).toThrow(
      "plage de dates est invalide",
    );
    expect(() => datesPlage("2027-01-01", "2027-02-30")).toThrow(
      "plage de dates est invalide",
    );
  });

  it("refuse une fin antérieure au début", () => {
    expect(() => datesPlage("2027-01-03", "2027-01-01")).toThrow(
      "ne peut pas précéder",
    );
  });

  it("refuse une plage de plus de 366 jours", () => {
    expect(() => datesPlage("2027-01-01", "2028-01-02")).toThrow("366 jours");
  });

  it("refuse un jour de semaine hors 1-7 ou non entier", () => {
    for (const jour of [0, 8, 9, 1.5]) {
      expect(() => datesPlage("2027-01-01", "2027-01-03", [jour])).toThrow(
        "jours de semaine sont invalides",
      );
    }
  });

  it("accepte une plage d'un seul jour sans filtre", () => {
    expect(datesPlage("2027-03-01", "2027-03-01")).toEqual(["2027-03-01"]);
  });
});

describe("validerRestrictionSejour", () => {
  it("refuse une date invalide", () => {
    expect(() =>
      validerRestrictionSejour({
        date: "2027-02-30",
        sejourMin: null,
        sejourMax: null,
        arriveeAutorisee: null,
        departAutorisee: null,
        stopSell: null,
      }),
    ).toThrow("date de la règle est invalide");
  });

  it("refuse une durée minimale non entière ou hors bornes", () => {
    const base = {
      date: "2027-01-01",
      sejourMax: null,
      arriveeAutorisee: null,
      departAutorisee: null,
      stopSell: null,
    };
    for (const sejourMin of [1.5, 366, -1]) {
      expect(() =>
        validerRestrictionSejour({ ...base, sejourMin }),
      ).toThrow("1 et 365 nuits");
    }
  });

  it("refuse une durée minimale nulle", () => {
    // `0` tombe sous la borne basse : même refus, jamais une règle à zéro.
    expect(() =>
      validerRestrictionSejour({
        date: "2027-01-01",
        sejourMin: 0,
        sejourMax: null,
        arriveeAutorisee: null,
        departAutorisee: null,
        stopSell: null,
      }),
    ).toThrow("1 et 365 nuits");
  });

  it("refuse une durée minimale supérieure à la maximale", () => {
    expect(() =>
      validerRestrictionSejour({
        date: "2027-01-01",
        sejourMin: 5,
        sejourMax: 3,
        arriveeAutorisee: null,
        departAutorisee: null,
        stopSell: null,
      }),
    ).toThrow("ne peut pas dépasser");
  });

  it("accepte des bornes valides et recopie les indicateurs", () => {
    expect(
      validerRestrictionSejour({
        date: "2027-01-01",
        sejourMin: 2,
        sejourMax: 7,
        arriveeAutorisee: false,
        departAutorisee: true,
        stopSell: false,
      }),
    ).toEqual({
      date: "2027-01-01",
      sejourMin: 2,
      sejourMax: 7,
      arriveeAutorisee: false,
      departAutorisee: true,
      stopSell: false,
    });
  });
});

describe("restrictionVide", () => {
  it("reconnaît une règle sans aucun réglage", () => {
    expect(
      restrictionVide({
        date: "2027-01-01",
        sejourMin: null,
        sejourMax: null,
        arriveeAutorisee: null,
        departAutorisee: null,
        stopSell: null,
      }),
    ).toBe(true);
  });

  it("reconnaît une règle qui porte au moins un réglage", () => {
    expect(
      restrictionVide({
        date: "2027-01-01",
        sejourMin: null,
        sejourMax: null,
        arriveeAutorisee: null,
        departAutorisee: null,
        stopSell: true,
      }),
    ).toBe(false);
  });
});

describe("motifSejourRefuse", () => {
  it("refuse des dates invalides ou une fin égale au début", () => {
    expect(motifSejourRefuse([], "pas-date", "2027-01-03")).toContain("invalides");
    expect(motifSejourRefuse([], "2027-01-03", "2027-01-03")).toContain("invalides");
  });

  it("refuse une nuit fermée à la vente", () => {
    const motif = motifSejourRefuse(
      [regle({ date: "2027-01-01", stopSell: true })],
      "2027-01-01",
      "2027-01-03",
    );
    expect(motif).toContain("n’est pas ouverte");
  });

  it("refuse une arrivée un jour interdit", () => {
    const motif = motifSejourRefuse(
      [regle({ date: "2027-01-01", arriveeAutorisee: false })],
      "2027-01-01",
      "2027-01-03",
    );
    expect(motif).toContain("arrivées ne sont pas autorisées");
  });

  it("refuse un départ un jour interdit", () => {
    const motif = motifSejourRefuse(
      [regle({ date: "2027-01-03", departAutorisee: false })],
      "2027-01-01",
      "2027-01-03",
    );
    expect(motif).toContain("départs ne sont pas autorisés");
  });

  it("refuse un séjour trop court, au singulier comme au pluriel", () => {
    const court = motifSejourRefuse(
      [regle({ date: "2027-01-01", sejourMin: 3 })],
      "2027-01-01",
      "2027-01-02",
    );
    expect(court).toContain("1 nuit est trop court");
    const courtPluriel = motifSejourRefuse(
      [regle({ date: "2027-01-01", sejourMin: 5 })],
      "2027-01-01",
      "2027-01-03",
    );
    expect(courtPluriel).toContain("2 nuits est trop court");
  });

  it("refuse un séjour trop long", () => {
    const motif = motifSejourRefuse(
      [regle({ date: "2027-01-01", sejourMax: 1 })],
      "2027-01-01",
      "2027-01-04",
    );
    expect(motif).toContain("dépasse le maximum");
  });

  it("accepte un séjour conforme", () => {
    expect(
      motifSejourRefuse(
        [regle({ date: "2027-01-01", sejourMin: 1, sejourMax: 30 })],
        "2027-01-01",
        "2027-01-03",
      ),
    ).toBeNull();
  });
});

describe("decrireRestriction", () => {
  it("décrit chaque règle, au singulier et au pluriel", () => {
    expect(
      decrireRestriction({
        sejourMin: 1,
        sejourMax: 5,
        arriveeAutorisee: false,
        departAutorisee: false,
        stopSell: true,
      }),
    ).toBe("min 1 nuit · max 5 nuits · arrivée interdite · départ interdit · vente arrêtée");
  });

  it("rend une chaîne vide pour une règle sans réglage", () => {
    expect(
      decrireRestriction({
        sejourMin: null,
        sejourMax: null,
        arriveeAutorisee: null,
        departAutorisee: null,
        stopSell: null,
      }),
    ).toBe("");
  });

  it("pluriel des minimums et maximums supérieurs à un", () => {
    expect(
      decrireRestriction({
        sejourMin: 2,
        sejourMax: 10,
        arriveeAutorisee: true,
        departAutorisee: true,
        stopSell: false,
      }),
    ).toBe("min 2 nuits · max 10 nuits");
  });

  it("singulier quand le maximum vaut un", () => {
    expect(
      decrireRestriction({
        sejourMin: null,
        sejourMax: 1,
        arriveeAutorisee: null,
        departAutorisee: null,
        stopSell: null,
      }),
    ).toBe("max 1 nuit");
  });
});