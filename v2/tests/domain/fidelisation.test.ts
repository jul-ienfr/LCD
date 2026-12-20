import { describe, expect, it } from "vitest";
import { resumerFidelisation } from "@/domain/fidelisation";

describe("fidélisation simple", () => {
  it("calcule clients, récurrence, LTV et part du CA récurrent", () => {
    const resume = resumerFidelisation([
      { clientEmail: "A@test.fr", montantCentimes: 60_000, statut: "confirmee" },
      { clientEmail: "a@test.fr", montantCentimes: 40_000, statut: "terminee" },
      { clientEmail: "b@test.fr", montantCentimes: 50_000, statut: "confirmee" },
      { clientEmail: "c@test.fr", montantCentimes: 30_000, statut: "annulee" },
      { clientEmail: null, montantCentimes: 90_000, statut: "confirmee" },
    ]);

    expect(resume).toEqual({
      clientsTotal: 2,
      clientsRecurrents: 1,
      tauxRecurrence: 0.5,
      caTotalCentimes: 150_000,
      ltvMoyenneCentimes: 75_000,
      caRecurrentsCentimes: 100_000,
      partCaRecurrents: 100_000 / 150_000,
      ltvRecurrentsCentimes: 100_000,
    });
  });

  it("renvoie des valeurs nulles sans client identifiable", () => {
    expect(
      resumerFidelisation([
        { clientEmail: "", montantCentimes: 10_000, statut: "confirmee" },
        { clientEmail: "x@test.fr", montantCentimes: 10_000, statut: "brouillon" },
      ]),
    ).toMatchObject({
      clientsTotal: 0,
      tauxRecurrence: null,
      ltvMoyenneCentimes: null,
      partCaRecurrents: null,
      ltvRecurrentsCentimes: null,
    });
  });
});