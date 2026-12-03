import { describe, expect, it } from "vitest";
import type { EvenementPaiementReussi } from "@/application/ports/paiement";
import { TraiterPaiementStripe } from "@/application/use-cases/traiter-paiement-stripe";
import { EcheancesPaiementRepositoryMemoire } from "../helpers/echeances-paiement-repository-memoire";
import { FactureRepositoryMemoire } from "../helpers/facture-repository-memoire";
import { PaiementRepositoryMemoire } from "../helpers/paiement-repository-memoire";

const tenantId = "[CARD_1]-8111-111111111111";
const reservationId = "33333333-[PHONE_1]-333333333333";

function evenement(metadata: EvenementPaiementReussi["metadata"]): EvenementPaiementReussi {
  return {
    type: "paiement_reussi",
    evenementId: "evt_test_bords_1",
    sessionId: "cs_test_bords_1",
    montantCentimes: 30_000,
    devise: "EUR",
    reference: "RES-1",
    metadata,
  };
}

describe("TraiterPaiementStripe — bords", () => {
  it("refuse une devise non supportée", async () => {
    const echeances = new EcheancesPaiementRepositoryMemoire();
    const [echeance] = await echeances.creerPlusieurs([
      {
        tenantId,
        reservationId,
        type: "acompte",
        montantCentimes: 30_000,
        exigibleLe: "2026-11-06",
      },
    ]);

    await expect(
      new TraiterPaiementStripe(
        new PaiementRepositoryMemoire(),
        new FactureRepositoryMemoire(),
        echeances,
      ).executer({
        ...evenement({ tenant_id: tenantId, echeance_id: echeance!.id }),
        devise: "USD",
      } as unknown as EvenementPaiementReussi),
    ).rejects.toThrow(/Devise Stripe non supportée/);
  });

  it("refuse le paiement d'une échéance sans échéancier disponible", async () => {
    await expect(
      new TraiterPaiementStripe(
        new PaiementRepositoryMemoire(),
        new FactureRepositoryMemoire(),
      ).executer(evenement({ tenant_id: tenantId, echeance_id: "e1" })),
    ).rejects.toThrow(/Échéancier indisponible/);
  });
});
