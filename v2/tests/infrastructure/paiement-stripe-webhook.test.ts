import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({
  env: {
    STRIPE_SECRET_KEY: "sk_test_webhook",
    STRIPE_WEBHOOK_SECRET: "whsec_test_webhook",
  },
}));

const { creerPaiementStripe } = await import(
  "@/infrastructure/adapters/paiement-stripe"
);

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function signer(payload: string): string {
  const timestamp = Math.floor(Date.now() / 1000);
  const signature = createHmac("sha256", "whsec_test_webhook")
    .update(`${timestamp}.${payload}`)
    .digest("hex");
  return `t=${timestamp},v1=${signature}`;
}

async function lire(payload: unknown) {
  const corps = JSON.stringify(payload);
  return creerPaiementStripe().verifierEtLireWebhook(corps, signer(corps));
}

describe("webhook Stripe : identifiant d'événement (FR-024)", () => {
  it("propage evt_... sur un paiement réussi", async () => {
    const evenement = await lire({
      id: "evt_paiement_1",
      type: "checkout.session.completed",
      data: {
        object: {
          id: "cs_test_1",
          amount_total: 30_000,
          client_reference_id: "RES-1",
          metadata: { tenant_id: "t1", echeance_id: "e1" },
        },
      },
    });

    expect(evenement.type).toBe("paiement_reussi");
    expect(evenement.evenementId).toBe("evt_paiement_1");
    if (evenement.type !== "paiement_reussi") return;
    expect(evenement.sessionId).toBe("cs_test_1");
    expect(evenement.metadata.echeance_id).toBe("e1");
  });

  it("propage evt_... sur un litige", async () => {
    const evenement = await lire({
      id: "evt_litige_1",
      type: "charge.dispute.created",
      data: {
        object: {
          id: "dp_test_1",
          amount: 12_500,
          currency: "eur",
          reason: "fraudulent",
          status: "needs_response",
        },
      },
    });

    expect(evenement.type).toBe("litige");
    expect(evenement.evenementId).toBe("evt_litige_1");
    if (evenement.type !== "litige") return;
    expect(evenement.litige.id).toBe("dp_test_1");
  });

  it("propage evt_... sur un type non géré", async () => {
    const evenement = await lire({
      id: "evt_autre_1",
      type: "customer.created",
      data: { object: { id: "cus_1" } },
    });

    expect(evenement.type).toBe("autre");
    expect(evenement.evenementId).toBe("evt_autre_1");
  });

  it("tolère un payload sans identifiant (trace impossible, traitement best-effort)", async () => {
    const evenement = await lire({
      type: "customer.created",
      data: { object: { id: "cus_1" } },
    });

    expect(evenement.evenementId).toBe("");
  });

  it("refuse une signature invalide", async () => {
    await expect(
      creerPaiementStripe().verifierEtLireWebhook('{"id":"evt_1"}', "t=1,v1=dead"),
    ).rejects.toThrow("Signature Stripe invalide.");
  });

  it("convertit amount_capturable_updated en empreinte autorisée", async () => {
    const evenement = await lire({
      id: "evt_pi_autorise",
      type: "payment_intent.amount_capturable_updated",
      data: {
        object: {
          id: "pi_caution_1",
          amount: 50_000,
          amount_capturable: 50_000,
          currency: "eur",
          metadata: { tenant_id: "t1", caution_id: "c1" },
        },
      },
    });

    expect(evenement.type).toBe("empreinte");
    if (evenement.type !== "empreinte") return;
    expect(evenement.sousType).toBe("autorisee");
    expect(evenement.paymentIntentId).toBe("pi_caution_1");
    expect(evenement.montantCentimes).toBe(50_000);
    expect(evenement.metadata.caution_id).toBe("c1");
  });

  it("convertit payment_intent.succeeded en empreinte capturée", async () => {
    const evenement = await lire({
      id: "evt_pi_capture",
      type: "payment_intent.succeeded",
      data: {
        object: {
          id: "pi_caution_1",
          amount: 50_000,
          amount_received: 12_000,
          currency: "eur",
          metadata: { tenant_id: "t1", caution_id: "c1" },
        },
      },
    });

    expect(evenement.type).toBe("empreinte");
    if (evenement.type !== "empreinte") return;
    expect(evenement.sousType).toBe("capturee");
    expect(evenement.montantCentimes).toBe(12_000);
  });

  it("convertit payment_intent.canceled en empreinte annulée", async () => {
    const evenement = await lire({
      id: "evt_pi_annule",
      type: "payment_intent.canceled",
      data: {
        object: {
          id: "pi_caution_1",
          amount: 50_000,
          currency: "eur",
          metadata: { tenant_id: "t1", caution_id: "c1" },
        },
      },
    });

    expect(evenement.type).toBe("empreinte");
    if (evenement.type !== "empreinte") return;
    expect(evenement.sousType).toBe("annulee");
  });
});
