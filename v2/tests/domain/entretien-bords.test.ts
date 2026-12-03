import { describe, expect, it } from "vitest";
import { ErreurMetier } from "@/domain/erreurs";
import {
  DESCRIPTION_ENTRETIEN_MAX,
  PRESTATAIRE_ENTRETIEN_MAX,
  validerEntretien,
} from "@/domain/entretien";

const base = {
  type: "entretien",
  date: "2026-03-04",
  titre: "Révision chaudière",
  coutCentimes: 5_000,
};

describe("validerEntretien — bords", () => {
  it("refuse une description trop longue", () => {
    expect(() =>
      validerEntretien({
        ...base,
        description: "x".repeat(DESCRIPTION_ENTRETIEN_MAX + 1),
      }),
    ).toThrow(/description/i);
  });

  it("refuse un prestataire trop long", () => {
    expect(() =>
      validerEntretien({
        ...base,
        prestataire: "x".repeat(PRESTATAIRE_ENTRETIEN_MAX + 1),
      }),
    ).toThrow(/prestataire/i);
  });

  it("nettoie les espaces et convertit un prestataire vide en null", () => {
    expect(validerEntretien({ ...base, prestataire: "   " })).toMatchObject({
      prestataire: null,
      description: "",
    });
  });

  it("lève une erreur métier dédiée", () => {
    try {
      validerEntretien({ ...base, coutCentimes: -1 });
      throw new Error("aurait dû lever");
    } catch (erreur) {
      expect(erreur).toBeInstanceOf(ErreurMetier);
    }
  });
});
