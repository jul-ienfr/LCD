import { describe, expect, it } from "vitest";
import {
  construireCalendrierAri,
  construireRestrictionsAri,
} from "@/domain/synchronisation-fournisseur";

describe("construireCalendrierAri — bords", () => {
  it("ignore une occupation aux dates invalides ou inversées", () => {
    const calendrier = construireCalendrierAri({
      debut: "2027-01-01",
      fin: "2027-01-04",
      occupations: [
        { debut: "pas-une-date", fin: "2027-01-02" },
        { debut: "2027-01-01", fin: "pas-une-date" },
        { debut: "2027-01-03", fin: "2027-01-02" },
      ],
      tarifs: [],
    });
    expect(calendrier.disponibilites.every((jour) => jour.disponible)).toBe(
      true,
    );
  });

  it("borne le buffer à la fin de la période", () => {
    const calendrier = construireCalendrierAri({
      debut: "2027-01-01",
      fin: "2027-01-05",
      occupations: [{ debut: "2027-01-02", fin: "2027-01-04" }],
      tarifs: [],
      bufferJours: 5,
    });
    expect(calendrier.disponibilites.map((jour) => jour.disponible)).toEqual([
      true,
      false,
      false,
      false,
    ]);
  });

  it("n'applique pas le buffer quand l'occupation finit à la limite", () => {
    const calendrier = construireCalendrierAri({
      debut: "2027-01-01",
      fin: "2027-01-04",
      occupations: [{ debut: "2027-01-02", fin: "2027-01-04" }],
      tarifs: [],
      bufferJours: 2,
    });
    expect(calendrier.disponibilites.map((jour) => jour.disponible)).toEqual([
      true,
      false,
      false,
    ]);
  });
});

describe("construireRestrictionsAri — bords", () => {
  const base = {
    externalPropertyId: "prop-1",
    debut: "2027-01-01",
    fin: "2027-01-10",
  };

  it("écarte les restrictions vides et conserve les autres champs", () => {
    const restrictions = construireRestrictionsAri({
      ...base,
      restrictions: [
        {
          date: "2027-01-02",
          sejourMin: null,
          sejourMax: null,
          arriveeAutorisee: null,
          departAutorisee: null,
          stopSell: null,
        },
        {
          date: "2027-01-03",
          sejourMin: 2,
          sejourMax: 5,
          arriveeAutorisee: true,
          departAutorisee: false,
          stopSell: true,
        },
        {
          date: "2027-01-04",
          sejourMin: null,
          sejourMax: null,
          arriveeAutorisee: true,
          departAutorisee: true,
          stopSell: null,
        },
      ],
    });
    expect(restrictions.map((r) => r.date)).toEqual([
      "2027-01-03",
      "2027-01-04",
    ]);
    expect(restrictions[0]).toMatchObject({
      sejourMin: 2,
      sejourMax: 5,
      arriveeAutorisee: true,
      departAutorisee: false,
      stopSell: true,
    });
    expect(restrictions[1]?.sejourMin).toBeUndefined();
    expect(restrictions[1]?.sejourMax).toBeUndefined();
    expect(restrictions[1]?.stopSell).toBeUndefined();
  });

  it("trie par date et inclut les identifiants externes", () => {
    const restrictions = construireRestrictionsAri({
      ...base,
      externalRoomTypeId: "room-1",
      externalRatePlanId: "rate-1",
      restrictions: [
        {
          date: "2027-01-05",
          sejourMin: 1,
          sejourMax: null,
          arriveeAutorisee: null,
          departAutorisee: null,
          stopSell: null,
        },
        {
          date: "2027-01-02",
          sejourMin: null,
          sejourMax: 3,
          arriveeAutorisee: null,
          departAutorisee: null,
          stopSell: null,
        },
      ],
    });
    expect(restrictions.map((r) => r.date)).toEqual([
      "2027-01-02",
      "2027-01-05",
    ]);
    expect(restrictions[0]).toMatchObject({
      externalPropertyId: "prop-1",
      externalRoomTypeId: "room-1",
      externalRatePlanId: "rate-1",
    });
  });
});

describe("construireRestrictionsAri — restriction vide", () => {
  it("ignore une ligne sans aucune contrainte", () => {
    const restrictions = construireRestrictionsAri({
      debut: "2027-01-01",
      fin: "2027-01-05",
      externalPropertyId: "prop-1",
      restrictions: [
        {
          date: "2027-01-03",
          sejourMin: null,
          sejourMax: null,
          arriveeAutorisee: null,
          departAutorisee: null,
          stopSell: null,
        },
      ],
    });
    expect(restrictions).toEqual([]);
  });
});
