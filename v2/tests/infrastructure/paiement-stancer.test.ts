/**
 * Contrat de l'adaptateur Stancer (API v2, T184).
 *
 * Aucun appel réel : `fetch` est remplacé et enregistre chaque requête. On
 * vérifie l'authentification Basic (clé seule), le corps des intentions de
 * paiement, la capture, le remboursement et la signature des webhooks
 * (`t=…,v1=…`, HMAC SHA-256 du `${t}.${corps}`, tolérance limitée).
 */
import { createHmac } from "node:crypto";
import { describe, expect, it, vi } from "vitest";
import { ErreurMetier } from "@/domain/erreurs";
import {
  creerPaiementStancer,
  lireSignatureStancer,
} from "@/infrastructure/adapters/paiement-stancer";

const SECRET = "a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4e5f6a1b2";
const MAINTENANT = new Date("2026-12-07T12:00:00.000Z");

function reponseJson(corps: unknown, statut = 200): () => Response {
  return () =>
    new Response(JSON.stringify(corps), {
      status: statut,
      headers: { "content-type": "application/json" },
    });
}

function espionFetch(reponses: (() => Response)[]) {
  const appels: { url: string; init?: RequestInit }[] = [];
  let index = 0;
  const impl = (async (url: RequestInfo | URL, init?: RequestInit) => {
    appels.push({ url: String(url), init });
    const fabrique = reponses[index++] ?? reponses[reponses.length - 1]!;
    return fabrique();
  }) as typeof fetch;
  return { impl, appels };
}

function creer(fetchImpl: typeof fetch) {
  return creerPaiementStancer({
    apiKey: "stest_test",
    webhookSecret: SECRET,
    baseUrl: "https://api.test",
    fetchImpl,
    maintenant: () => MAINTENANT,
  });
}

function corps(appel: { init?: RequestInit }): Record<string, unknown> {
  return JSON.parse(String(appel.init!.body));
}

function signer(payload: string, horodatage = Math.floor(MAINTENANT.getTime() / 1000)) {
  const signature = createHmac("sha256", Buffer.from(SECRET, "hex"))
    .update(`${horodatage}.${payload}`, "utf8")
    .digest("hex");
  return `t=${horodatage},v1=${signature}`;
}

describe("adaptateur Stancer", () => {
  it("crée une session de paiement hébergée avec authentification Basic", async () => {
    const espion = espionFetch([
      reponseJson({
        id: "pi_aaaaaaaaaaaaaaaaaaaaaaaa",
        url: "https://payment.test/pi_x",
        status: "require_payment_method",
        amount: 36_000,
        currency: "eur",
        created_at: MAINTENANT.toISOString(),
        origin: 1,
        threeds: "required",
      }),
    ]);
    const paiement = creer(espion.impl);

    const session = await paiement.creerSession({
      ref: "LCD-2026-001",
      montantCentimes: 36_000,
      devise: "EUR",
      description: "Réservation LCD",
      successUrl: "https://lcd.test/retour",
      cancelUrl: "https://lcd.test/reserver",
      metadata: { tenant_id: "t1", facture_id: "f1" },
    });

    expect(session).toEqual({
      id: "pi_aaaaaaaaaaaaaaaaaaaaaaaa",
      url: "https://payment.test/pi_x",
      statut: "ouverte",
    });
    expect(espion.appels[0]!.url).toBe("https://api.test/v2/payment_intents/");
    expect(espion.appels[0]!.init?.method).toBe("POST");
    expect(espion.appels[0]!.init?.headers).toMatchObject({
      authorization: `Basic ${Buffer.from("stest_test:").toString("base64")}`,
      "Idempotency-Key": "LCD-2026-001",
    });
    expect(corps(espion.appels[0]!)).toMatchObject({
      amount: 36_000,
      currency: "eur",
      capture: true,
      return_url: "https://lcd.test/retour",
      unique_id: "LCD-2026-001",
      metadata: { tenant_id: "t1", facture_id: "f1", reference: "LCD-2026-001" },
    });
  });

  it("crée une intention de caution sans capture", async () => {
    const espion = espionFetch([
      reponseJson({
        id: "pi_aaaaaaaaaaaaaaaaaaaaaaaa",
        url: "https://payment.test/pi_x",
        status: "require_payment_method",
        amount: 50_000,
        currency: "eur",
        created_at: MAINTENANT.toISOString(),
        origin: 1,
        threeds: "required",
      }),
    ]);
    const paiement = creer(espion.impl);

    const session = await paiement.creerSessionEmpreinte!({
      ref: "CAUTION-1",
      montantCentimes: 50_000,
      devise: "EUR",
      successUrl: "https://lcd.test/caution-ok",
      cancelUrl: "https://lcd.test/caution-ko",
      metadata: { tenant_id: "t1", caution_id: "c1" },
    });

    expect(session.id).toBe("pi_aaaaaaaaaaaaaaaaaaaaaaaa");
    expect(corps(espion.appels[0]!).capture).toBe(false);
  });

  it("capture le montant autorisé et refuse une capture partielle non documentée", async () => {
    const espion = espionFetch([
      reponseJson({ id: "pi_x", amount: 50_000, status: "authorized" }),
      reponseJson({ id: "pi_x", amount: 50_000, status: "captured" }),
    ]);
    const paiement = creer(espion.impl);

    await expect(
      paiement.capturerEmpreinte!("pi_x", 12_000),
    ).rejects.toMatchObject({ code: "FOURNISSEUR_NON_SUPPORTE" });
    expect(espion.appels).toHaveLength(1);

    const capture = await paiement.capturerEmpreinte!("pi_x", 50_000);
    expect(capture).toMatchObject({
      id: "pi_x",
      montantCentimes: 50_000,
      statut: "capture",
    });
    expect(espion.appels.at(-1)?.url).toContain("/capture");
  });

  it("rembourse une intention avec montant optionnel", async () => {
    const espion = espionFetch([
      reponseJson({ id: "refd_x", amount: 10_000, status: "to_refund" }),
    ]);
    const paiement = creer(espion.impl);

    const remboursement = await paiement.rembourser!("pi_x", 10_000);

    expect(remboursement).toMatchObject({
      id: "refd_x",
      montantCentimes: 10_000,
      statut: "en_attente",
    });
    expect(corps(espion.appels[0]!)).toEqual({ amount: 10_000 });
  });

  it("vérifie la signature du webhook et mappe un paiement capturé", async () => {
    const espion = espionFetch([]);
    const paiement = creer(espion.impl);
    const payload = JSON.stringify({
      id: "evt_stancer_1",
      type: "payment_intent.captured",
      data: {
        id: "pi_aaaaaaaaaaaaaaaaaaaaaaaa",
        amount: 36_000,
        currency: "eur",
        status: "captured",
        metadata: { reference: "LCD-2026-001", tenant_id: "t1" },
      },
    });

    const evenement = await paiement.verifierEtLireWebhook(payload, signer(payload));

    expect(evenement).toMatchObject({
      type: "paiement_reussi",
      evenementId: "evt_stancer_1",
      sessionId: "pi_aaaaaaaaaaaaaaaaaaaaaaaa",
      montantCentimes: 36_000,
      reference: "LCD-2026-001",
    });
    expect(espion.appels).toHaveLength(0);
  });

  it("mappe une autorisation en empreinte", async () => {
    const paiement = creer(espionFetch([]).impl);
    const payload = JSON.stringify({
      id: "evt_stancer_2",
      type: "payment_intent.authorized",
      data: {
        id: "pi_aaaaaaaaaaaaaaaaaaaaaaaa",
        amount: 50_000,
        currency: "eur",
        status: "authorized",
        metadata: { tenant_id: "t1", caution_id: "c1" },
      },
    });

    const evenement = await paiement.verifierEtLireWebhook(payload, signer(payload));

    expect(evenement).toMatchObject({
      type: "empreinte",
      sousType: "autorisee",
      paymentIntentId: "pi_aaaaaaaaaaaaaaaaaaaaaaaa",
      montantCentimes: 50_000,
    });
  });

  it("refuse une signature invalide ou un horodatage expiré", async () => {
    const paiement = creer(espionFetch([]).impl);
    const payload = JSON.stringify({
      id: "evt_stancer_3",
      type: "payment_intent.captured",
      data: { id: "pi_x", amount: 100, status: "captured", metadata: {} },
    });
    const horodatage = Math.floor(MAINTENANT.getTime() / 1000);

    await expect(
      paiement.verifierEtLireWebhook(payload, `t=${horodatage},v1=${"0".repeat(64)}`),
    ).rejects.toBeInstanceOf(ErreurMetier);

    const ancienne = horodatage - 3_600;
    await expect(
      paiement.verifierEtLireWebhook(payload, signer(payload, ancienne)),
    ).rejects.toThrow(/invalide|expirée/);
    expect(lireSignatureStancer(`t=${ancienne},v1=${"a".repeat(64)}`, MAINTENANT)).toBeNull();
  });

  it("refuse de s'instancier sans clé API", () => {
    expect(() =>
      creerPaiementStancer({ apiKey: "", webhookSecret: SECRET }),
    ).toThrow(/STANCER_API_KEY/);
  });
});

describe("lireSignatureStancer", () => {
  it("accepte l'en-tête officiel t=…,v1=…", () => {
    const horodatage = Math.floor(MAINTENANT.getTime() / 1000);
    const lue = lireSignatureStancer(
      `t=${horodatage},v1=${"ab".repeat(32)}`,
      MAINTENANT,
    );
    expect(lue?.horodatage).toBe(horodatage);
  });
});
