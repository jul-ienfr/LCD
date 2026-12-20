import { createHmac } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({
  env: {
    BTCPAY_URL: "https://btcpay.test",
    BTCPAY_STORE_ID: "store-1",
    BTCPAY_API_KEY: "api-key",
    BTCPAY_WEBHOOK_SECRET: "whsec-btcpay",
  },
}));

import { creerPaiementBtcpay } from "@/infrastructure/adapters/paiement-btcpay";

const fetchMock = vi.fn();

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function json(donnees: unknown): Response {
  return new Response(JSON.stringify(donnees), {
    status: 200,
    headers: { "content-type": "application/json" },
  });
}

describe("BTCPay", () => {
  it("crée une facture en EUR", async () => {
    fetchMock.mockResolvedValue(
      json({
        id: "inv-1",
        checkoutLink: "https://btcpay.test/i/inv-1",
        status: "New",
      }),
    );

    const facture = await creerPaiementBtcpay().creerFacture({
      ref: "ech-1",
      montantCentimes: 50_000,
      devise: "EUR",
      description: "Acompte",
      redirectUrl: "https://lcd.test/reserver/REF?paiement=ok",
      metadata: { tenant_id: "t1", echeance_id: "ech-1" },
    });

    expect(facture).toMatchObject({
      id: "inv-1",
      url: "https://btcpay.test/i/inv-1",
    });
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/api/v1/stores/store-1/invoices");
    const corps = JSON.parse(String(options.body)) as {
      amount: string;
      currency: string;
      metadata: Record<string, string>;
    };
    expect(corps.amount).toBe("500.00");
    expect(corps.currency).toBe("EUR");
    expect(corps.metadata.echeance_id).toBe("ech-1");
  });

  it("vérifie la signature et lit le paiement", async () => {
    fetchMock
      .mockResolvedValueOnce(
        json({
          id: "inv-1",
          amount: "500.00",
          currency: "EUR",
          metadata: { tenant_id: "t1", echeance_id: "ech-1" },
        }),
      )
      .mockResolvedValueOnce(
        json([
          {
            cryptoCode: "BTC",
            rate: "100000",
            totalPaid: "0.005",
            networkFee: "0.00001",
            destination: "bc1qdest",
            payments: [{ id: "tx-1", value: "0.005", status: "Settled" }],
          },
        ]),
      );

    const payload = JSON.stringify({
      type: "InvoiceSettled",
      invoiceId: "inv-1",
    });
    const signature = `sha256=${createHmac("sha256", "whsec-btcpay")
      .update(payload)
      .digest("hex")}`;

    const evenement = await creerPaiementBtcpay().verifierEtLireWebhook(
      payload,
      signature,
    );

    expect(evenement).toMatchObject({
      factureId: "inv-1",
      statut: "confirme",
      actif: "BTC",
      reseau: "bitcoin",
      montantCrypto: "0.005",
      tauxEur: "100000",
      txid: "tx-1",
      montantEurCentimes: 50_000,
      metadata: { tenant_id: "t1", echeance_id: "ech-1" },
    });
    expect(evenement.fraisReseauCentimes).toBe(100);
  });

  it("refuse une signature invalide", async () => {
    const payload = JSON.stringify({
      type: "InvoiceSettled",
      invoiceId: "inv-1",
    });
    await expect(
      creerPaiementBtcpay().verifierEtLireWebhook(payload, "sha256=deadbeef"),
    ).rejects.toThrow("Signature BTCPay invalide");
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
