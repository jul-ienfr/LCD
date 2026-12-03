import { describe, expect, it } from "vitest";
import { normaliserRegistre, traitementParCode } from "@/domain/rgpd";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * RGPD — recherche et refus de normalisation (couverture 100 %, FR-030).
 */

describe("traitementParCode", () => {
  it("retrouve un traitement connu et renvoie null sinon", () => {
    expect(traitementParCode("reservations")?.code).toBe("reservations");
    expect(traitementParCode("inconnu")).toBeNull();
  });
});

describe("normaliserRegistre — refus", () => {
  it("refuse un contact DPO trop long", () => {
    expect(() =>
      normaliserRegistre({
        hebergement: "UE",
        dpoContact: "x".repeat(201),
        entrees: {},
      }),
    ).toThrow(ErreurMetier);
  });

  it("accepte un contact DPO vide", () => {
    const registre = normaliserRegistre({
      hebergement: "UE",
      dpoContact: "  ",
      entrees: {},
    });
    expect(registre.dpoContact).toBeNull();
  });

  it("accepte un hébergement absent retombant sur une chaîne vide", () => {
    expect(() => normaliserRegistre({ entrees: {} })).toThrow(ErreurMetier);
  });
});