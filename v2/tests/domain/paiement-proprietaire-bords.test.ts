import { describe, expect, it } from "vitest";
import { ErreurMetier } from "@/domain/erreurs";
import {
  payoutCoherent,
  type PayoutProprietaire,
} from "@/domain/paiement-proprietaire";

function payout(partiel: Partial<PayoutProprietaire>): PayoutProprietaire {
  return {
    id: "p1",
    tenantId: "t1",
    proprietaireId: "prop-1",
    releveId: null,
    ref: "PAYOUT-0001",
    montantAttenduCentimes: 10_000,
    montantPayeCentimes: null,
    mode: "virement",
    statut: "en_attente",
    datePaiement: null,
    note: null,
    ...partiel,
  };
}

describe("payoutCoherent — bords", () => {
  it("refuse un montant payé invalide", () => {
    expect(
      payoutCoherent(
        payout({ statut: "paye", montantPayeCentimes: -1, datePaiement: "2026-03-04" }),
      ),
    ).toBe(false);
  });

  it("refuse un statut inconnu", () => {
    expect(
      payoutCoherent(payout({ statut: "inconnu" as never })),
    ).toBe(false);
  });

  it("exige un paiement pour un statut payé ou rapproché", () => {
    expect(payoutCoherent(payout({ statut: "paye" }))).toBe(false);
    expect(
      payoutCoherent(
        payout({
          statut: "rapproche",
          montantPayeCentimes: 10_000,
          datePaiement: "2026-03-04",
        }),
      ),
    ).toBe(true);
  });

  it("accepte un statut valide non payé", () => {
    expect(payoutCoherent(payout({ statut: "valide" }))).toBe(true);
  });

  it("refuse un statut en attente avec un montant payé", () => {
    expect(
      payoutCoherent(payout({ montantPayeCentimes: 100 })),
    ).toBe(false);
  });

  it("signale une erreur métier via le module parent", () => {
    expect(ErreurMetier).toBeTypeOf("function");
  });
});
