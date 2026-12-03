import { describe, expect, it } from "vitest";
import { ErreurMetier } from "@/domain/erreurs";
import { validerAutomatisation } from "@/domain/automatisation-message";

const base = {
  code: "bienvenue",
  libelle: "Bienvenue",
  declencheur: "reservation_creee",
  canal: "email",
  modele: "Bonjour {{nom}}, bienvenue dans notre logement.",
  conditions: {},
};

describe("validerAutomatisation — bords", () => {
  it("refuse un sujet de plus de 200 caractères", () => {
    expect(() =>
      validerAutomatisation({ ...base, sujet: "x".repeat(201) }),
    ).toThrow(/Sujet trop long/);
  });

  it("refuse un minimum de nuits inférieur à 1", () => {
    expect(() =>
      validerAutomatisation({
        ...base,
        conditions: { nuitsMin: 0 },
      }),
    ).toThrow(/minimum de nuits/);
  });

  it("accepte une automatisation valide avec un sujet et des conditions", () => {
    expect(() =>
      validerAutomatisation({
        ...base,
        sujet: "  Votre séjour  ",
        conditions: { nuitsMin: 2, nuitsMax: 5, canaux: ["email"] },
      }),
    ).not.toThrow();
  });

  it("lève une erreur métier dédiée", () => {
    try {
      validerAutomatisation({ ...base, conditions: { nuitsMin: 0 } });
      throw new Error("aurait dû lever");
    } catch (erreur) {
      expect(erreur).toBeInstanceOf(ErreurMetier);
    }
  });
});
