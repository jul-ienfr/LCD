import { describe, expect, it } from "vitest";
import {
  validationSensibleValide,
  validerSortieArgent,
} from "@/domain/validation-sensible";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Validation sensible — refus (couverture 100 %, FR-030).
 */

const base = {
  type: "remboursement",
  beneficiaire: "Camille",
  montantCentimes: 2000,
  motif: "Remboursement",
  reference: undefined,
};

describe("validationSensibleValide", () => {
  it("reconnaît les types connus et refuse les autres", () => {
    expect(validationSensibleValide("caution_retenue")).toBe(true);
    expect(validationSensibleValide("inconnu")).toBe(false);
  });
});

describe("validerSortieArgent — refus", () => {
  it("refuse un type inconnu", () => {
    expect(() =>
      validerSortieArgent({ ...base, type: "inconnu" }),
    ).toThrow(ErreurMetier);
  });

  it("refuse un montant nul, négatif ou non entier", () => {
    for (const montantCentimes of [0, -1, 1.5]) {
      expect(() =>
        validerSortieArgent({ ...base, montantCentimes }),
      ).toThrow(ErreurMetier);
    }
  });

  it("refuse un bénéficiaire trop court ou trop long", () => {
    expect(() =>
      validerSortieArgent({ ...base, beneficiaire: "A" }),
    ).toThrow(ErreurMetier);
    expect(() =>
      validerSortieArgent({ ...base, beneficiaire: "x".repeat(121) }),
    ).toThrow(ErreurMetier);
  });

  it("refuse un motif trop court ou trop long", () => {
    expect(() => validerSortieArgent({ ...base, motif: "ab" })).toThrow(
      ErreurMetier,
    );
    expect(() =>
      validerSortieArgent({ ...base, motif: "x".repeat(501) }),
    ).toThrow(ErreurMetier);
  });

  it("refuse une référence trop longue", () => {
    expect(() =>
      validerSortieArgent({ ...base, reference: "x".repeat(121) }),
    ).toThrow(ErreurMetier);
  });

  it("accepte une sortie valide sans référence", () => {
    expect(validerSortieArgent(base)).toMatchObject({ reference: "" });
  });
});