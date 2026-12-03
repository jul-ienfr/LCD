import { describe, expect, it } from "vitest";
import {
  calculerRemise,
  codePromoValide,
  normaliserCodePromo,
  promotionApplicable,
  type Promotion,
} from "@/domain/promotion";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Promotions — refus et bornes de remise (couverture 100 %, FR-030).
 */

function promo(over: Partial<Promotion> = {}): Promotion {
  return {
    id: "p1",
    code: "ETE-2026",
    type: "pourcentage",
    valeur: 10,
    conditions: {},
    actif: true,
    debutAt: null,
    finAt: null,
    ...over,
  };
}

const CONTEXTE = {
  nuits: 4,
  montantCentimes: 50_000,
  logementId: "l1",
  date: "2026-07-01",
};

describe("code promotionnel", () => {
  it("normalise et valide la forme", () => {
    expect(normaliserCodePromo("  ete-2026 ")).toBe("ETE-2026");
    expect(codePromoValide("ab")).toBe(false);
    expect(codePromoValide("ete 2026")).toBe(false);
  });
});

describe("promotionApplicable — refus", () => {
  it("refuse un type inconnu", () => {
    expect(
      promotionApplicable(
        promo({ type: "gratuit" as Promotion["type"] }),
        CONTEXTE,
      ),
    ).toBe(false);
  });

  it("refuse une valeur invalide", () => {
    expect(promotionApplicable(promo({ valeur: 0 }), CONTEXTE)).toBe(false);
    expect(promotionApplicable(promo({ valeur: 1.5 }), CONTEXTE)).toBe(false);
    expect(
      promotionApplicable(promo({ valeur: 101 }), CONTEXTE),
    ).toBe(false);
  });

  it("refuse hors plage de nuits", () => {
    expect(
      promotionApplicable(promo({ conditions: { maxNuits: 2 } }), CONTEXTE),
    ).toBe(false);
    expect(
      promotionApplicable(promo({ conditions: { minNuits: 10 } }), CONTEXTE),
    ).toBe(false);
  });

  it("refuse sous le montant minimum", () => {
    expect(
      promotionApplicable(
        promo({ conditions: { minMontantCentimes: 60_000 } }),
        CONTEXTE,
      ),
    ).toBe(false);
  });

  it("refuse avant le début et après la fin", () => {
    expect(
      promotionApplicable(
        promo({ debutAt: new Date("2026-08-01T00:00:00Z") }),
        CONTEXTE,
      ),
    ).toBe(false);
    expect(
      promotionApplicable(
        promo({ finAt: new Date("2026-06-01T00:00:00Z") }),
        CONTEXTE,
      ),
    ).toBe(false);
  });
});

describe("calculerRemise — erreurs et bornes", () => {
  it("refuse un montant invalide", () => {
    expect(() => calculerRemise(promo(), -1)).toThrow(ErreurMetier);
    expect(() => calculerRemise(promo(), 1.2)).toThrow(ErreurMetier);
  });

  it("refuse une promotion inapplicable", () => {
    expect(() => calculerRemise(promo({ valeur: 0 }), 1000)).toThrow(
      ErreurMetier,
    );
    expect(() =>
      calculerRemise(promo({ type: "montant", valeur: 2000 }), 1000),
    ).not.toThrow();
  });

  it("plafonne la remise au montant restant", () => {
    expect(calculerRemise(promo({ type: "montant", valeur: 2000 }), 1000)).toBe(
      1000,
    );
  });
});
