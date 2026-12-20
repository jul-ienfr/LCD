import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/env", () => ({
  env: {
    STRIPE_SECRET_KEY: "sk_test_reservation",
    STRIPE_WEBHOOK_SECRET: "whsec_test",
  },
}));

const { creerPaiementStripe } = await import(
  "@/infrastructure/adapters/paiement-stripe"
);

const fetchMock = vi.fn();
vi.stubGlobal("fetch", fetchMock);

function reponseJson(donnees: unknown, ok = true, status = 200) {
  return {
    ok,
    status,
    json: async () => donnees,
    text: async () => JSON.stringify(donnees),
  } as unknown as Response;
}

describe("adapter Stripe — réservation directe", () => {
  beforeEach(() => fetchMock.mockReset());
  afterEach(() => fetchMock.mockReset());

  it("crée une session Checkout avec métadonnées dupliquées sur le PaymentIntent", async () => {
    fetchMock.mockResolvedValueOnce(
      reponseJson({
        id: "cs_test_1",
        url: "https://checkout.stripe.test/cs_test_1",
        status: "open",
      }),
    );

    const session = await creerPaiementStripe().creerSession({
      ref: "echeance-1",
      montantCentimes: 36_000,
      devise: "EUR",
      description: "Acompte de réservation",
      emailClient: "camille@example.test",
      successUrl: "https://lcd.test/reserver/DIR-1?paiement=ok",
      cancelUrl: "https://lcd.test/reserver/DIR-1?paiement=annule",
      metadata: { tenant_id: "t1", echeance_id: "echeance-1" },
    });

    expect(session).toEqual({
      id: "cs_test_1",
      url: "https://checkout.stripe.test/cs_test_1",
      statut: "ouverte",
    });

    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/checkout/sessions");
    const corps = String(options.body);
    expect(corps).toContain("line_items%5B0%5D%5Bprice_data%5D%5Bunit_amount%5D=36000");
    expect(corps).toContain("customer_email=camille%40example.test");
    expect(corps).toContain("metadata%5Becheance_id%5D=echeance-1");
    expect(corps).toContain(
      "payment_intent_data%5Bmetadata%5D%5Becheance_id%5D=echeance-1",
    );
  });

  it("remonte l'erreur Stripe sur échec de session", async () => {
    fetchMock.mockResolvedValueOnce(
      reponseJson({ error: { message: "carte refusée" } }, false, 402),
    );
    await expect(
      creerPaiementStripe().creerSession({
        ref: "echeance-2",
        montantCentimes: 10_000,
        devise: "EUR",
        description: "Solde",
        successUrl: "https://lcd.test/ok",
        cancelUrl: "https://lcd.test/ko",
      }),
    ).rejects.toThrow("Stripe 402");
  });

  it("rembourse un PaymentIntent et remonte l'échec", async () => {
    fetchMock.mockResolvedValueOnce(
      reponseJson({ id: "re_1", amount: 36_000, status: "succeeded" }),
    );
    const resultat = await creerPaiementStripe().rembourser?.(
      "pi_test1",
      36_000,
    );
    expect(resultat).toEqual({
      id: "re_1",
      montantCentimes: 36_000,
      statut: "rembourse",
    });
    const [url, options] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/refunds");
    expect(String(options.body)).toContain("payment_intent=pi_test1");

    fetchMock.mockResolvedValueOnce(reponseJson({}, false, 400));
    await expect(
      creerPaiementStripe().rembourser?.("pi_test2", 1_000),
    ).rejects.toThrow("Stripe remboursement 400");
  });

  it("refuse un identifiant de paiement invalide au remboursement", async () => {
    await expect(
      creerPaiementStripe().rembourser?.("pas-un-pi", 1_000),
    ).rejects.toThrow("invalide");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("résout une session Checkout en PaymentIntent avant de rembourser", async () => {
    fetchMock
      .mockResolvedValueOnce(reponseJson({ payment_intent: "pi_abc123" }))
      .mockResolvedValueOnce(
        reponseJson({ id: "re_9", amount: 1_000, status: "succeeded" }),
      );

    const resultat = await creerPaiementStripe().rembourser?.(
      "cs_test_abc",
      1_000,
    );
    expect(resultat?.statut).toBe("rembourse");
    const [urlSession] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(urlSession).toContain("/checkout/sessions/cs_test_abc");
    const [urlRefund, options] = fetchMock.mock.calls[1] as [
      string,
      RequestInit,
    ];
    expect(urlRefund).toContain("/refunds");
    expect(String(options.body)).toContain("payment_intent=pi_abc123");
  });

  it("refuse une session sans PaymentIntent remboursable", async () => {
    fetchMock.mockResolvedValueOnce(reponseJson({ payment_intent: null }));
    await expect(
      creerPaiementStripe().rembourser?.("cs_test_vide", 1_000),
    ).rejects.toThrow("sans PaymentIntent");
  });

  it("rejoue un 429 avec la même clé d'idempotence (FR-022)", async () => {
    fetchMock
      .mockResolvedValueOnce(reponseJson({ error: "rate" }, false, 429))
      .mockResolvedValueOnce(
        reponseJson({ id: "re_2", amount: 1_000, status: "succeeded" }),
      );

    const resultat = await creerPaiementStripe().rembourser?.("pi_429", 1_000);
    expect(resultat?.id).toBe("re_2");
    expect(fetchMock).toHaveBeenCalledTimes(2);
    const cles = fetchMock.mock.calls.map((appel) => {
      const init = appel[1] as RequestInit;
      return new Headers(init.headers).get("Idempotency-Key");
    });
    expect(cles[0]).toBeTruthy();
    expect(cles[1]).toBe(cles[0]);
  });

  it("rejoue un 500 puis relance l'erreur après épuisement", async () => {
    fetchMock.mockResolvedValue(reponseJson({ error: "boom" }, false, 500));
    await expect(
      creerPaiementStripe().creerSession({
        ref: "echeance-500",
        montantCentimes: 10_000,
        devise: "EUR",
        description: "Solde",
        successUrl: "https://lcd.test/ok",
        cancelUrl: "https://lcd.test/ko",
      }),
    ).rejects.toThrow("Stripe 500");
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });
});
