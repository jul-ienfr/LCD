import { describe, expect, it } from "vitest";
import { joursGap } from "@/domain/gap-nights";

describe("joursGap", () => {
  const occupations = [
    { debut: "2027-03-01", fin: "2027-03-04" },
    { debut: "2027-03-05", fin: "2027-03-08" },
  ];

  it("repère une nuit isolée entre deux séjours", () => {
    const gaps = joursGap({
      debut: "2027-03-01",
      fin: "2027-03-10",
      occupations,
      nuitsMax: 1,
    });
    expect([...gaps]).toEqual(["2027-03-04"]);
  });

  it("ne dépasse pas la fenêtre demandée", () => {
    const trous = [
      { debut: "2027-03-01", fin: "2027-03-03" },
      { debut: "2027-03-06", fin: "2027-03-08" },
    ];
    const un = joursGap({
      debut: "2027-03-01",
      fin: "2027-03-10",
      occupations: trous,
      nuitsMax: 1,
    });
    expect(un.size).toBe(0);
    const trois = joursGap({
      debut: "2027-03-01",
      fin: "2027-03-10",
      occupations: trous,
      nuitsMax: 3,
    });
    expect([...trois].sort()).toEqual([
      "2027-03-03",
      "2027-03-04",
      "2027-03-05",
    ]);
  });

  it("ignore les bords de période et les séjours annulés absents", () => {
    const gaps = joursGap({
      debut: "2027-03-05",
      fin: "2027-03-10",
      occupations: [{ debut: "2027-03-06", fin: "2027-03-08" }],
      nuitsMax: 3,
    });
    expect(gaps.size).toBe(0);
  });

  it("refuse une période invalide", () => {
    expect(() =>
      joursGap({
        debut: "2027-03-10",
        fin: "2027-03-01",
        occupations: [],
        nuitsMax: 1,
      }),
    ).toThrow("Période gap invalide");
  });
});

describe("occupations invalides", () => {
  it("ignore une occupation mal datée ou vide", () => {
    const gaps = joursGap({
      debut: "2027-03-01",
      fin: "2027-03-05",
      occupations: [
        { debut: "pas-une-date", fin: "2027-03-03" },
        { debut: "2027-03-02", fin: "2027-03-02" },
      ],
      nuitsMax: 1,
    });
    expect(gaps.size).toBe(0);
  });
});
