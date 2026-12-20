import { createHmac, timingSafeEqual } from "node:crypto";
import type {
  EvenementCrypto,
  FactureCrypto,
  FactureCryptoIntention,
  PaiementCrypto,
} from "@/application/ports/paiement-crypto";
import type { ActifCrypto, ReseauCrypto } from "@/domain/paiement";
import { env } from "@/lib/env";

interface ReponseFactureBtcpay {
  id?: string;
  checkoutLink?: string;
  status?: string;
  expirationTime?: number | string;
  amount?: string | number;
  currency?: string;
  metadata?: Record<string, string>;
}

interface ReponseMoyenPaiementBtcpay {
  paymentMethod?: string;
  cryptoCode?: string;
  rate?: string | number;
  totalPaid?: string | number;
  networkFee?: string | number;
  destination?: string;
  payments?: Array<{
    id?: string;
    value?: string;
    status?: string;
    destination?: string;
  }>;
}

function nombre(valeur: unknown): number {
  const n = Number(valeur);
  return Number.isFinite(n) ? n : 0;
}

function centimes(valeur: unknown): number {
  return Math.round(nombre(valeur) * 100);
}

function actifDepuisCode(code: string): ActifCrypto {
  const propre = code.toUpperCase();
  if (propre.includes("LIGHTNING")) return "LIGHTNING";
  if (propre.startsWith("BTC")) return "BTC";
  if (propre.startsWith("ETH")) return "ETH";
  if (propre.startsWith("USDT")) return "USDT";
  if (propre.startsWith("USDC")) return "USDC";
  if (propre.startsWith("EURC")) return "EURC";
  return "BTC";
}

function reseauDepuisCode(code: string): ReseauCrypto {
  const propre = code.toUpperCase();
  if (propre.includes("LIGHTNING")) return "lightning";
  if (propre.startsWith("BTC")) return "bitcoin";
  if (propre.startsWith("ETH")) return "ethereum";
  if (propre.includes("USDT")) return "tron";
  return "bitcoin";
}

function statutFacture(statut: string | undefined): FactureCrypto["statut"] {
  if (statut === "Settled" || statut === "Processing") return "payee";
  if (statut === "Expired" || statut === "Invalid") return "expiree";
  return "ouverte";
}

function cleBtcpay(): {
  base: string;
  storeId: string;
  apiKey: string;
} {
  if (!env.BTCPAY_URL || !env.BTCPAY_STORE_ID || !env.BTCPAY_API_KEY) {
    throw new Error(
      "BTCPay non configuré : renseignez BTCPAY_URL, BTCPAY_STORE_ID et BTCPAY_API_KEY.",
    );
  }
  return {
    base: env.BTCPAY_URL.replace(/\/$/, ""),
    storeId: env.BTCPAY_STORE_ID,
    apiKey: env.BTCPAY_API_KEY,
  };
}

async function appelBtcpay<T>(
  url: string,
  apiKey: string,
  init: RequestInit = {},
): Promise<T> {
  const reponse = await fetch(url, {
    ...init,
    headers: {
      Authorization: `token ${apiKey}`,
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
    signal: AbortSignal.timeout(20_000),
  });
  if (!reponse.ok) {
    const detail = await reponse.text();
    throw new Error(`BTCPay ${reponse.status} : ${detail.slice(0, 300)}`);
  }
  return (await reponse.json()) as T;
}

export function creerPaiementBtcpay(): PaiementCrypto {
  const { base, storeId, apiKey } = cleBtcpay();

  async function lireFacture(invoiceId: string): Promise<ReponseFactureBtcpay> {
    return appelBtcpay<ReponseFactureBtcpay>(
      `${base}/api/v1/stores/${storeId}/invoices/${encodeURIComponent(invoiceId)}`,
      apiKey,
    );
  }

  async function lireMoyens(
    invoiceId: string,
  ): Promise<ReponseMoyenPaiementBtcpay[]> {
    return appelBtcpay<ReponseMoyenPaiementBtcpay[]>(
      `${base}/api/v1/stores/${storeId}/invoices/${encodeURIComponent(invoiceId)}/payment-methods`,
      apiKey,
    );
  }

  return {
    async creerFacture(
      intention: FactureCryptoIntention,
    ): Promise<FactureCrypto> {
      const facture = await appelBtcpay<ReponseFactureBtcpay>(
        `${base}/api/v1/stores/${storeId}/invoices`,
        apiKey,
        {
          method: "POST",
          body: JSON.stringify({
            amount: (intention.montantCentimes / 100).toFixed(2),
            currency: intention.devise,
            metadata: {
              ...(intention.metadata ?? {}),
              ref: intention.ref,
              description: intention.description,
            },
            checkout: {
              redirectURL: intention.redirectUrl,
              redirectAutomatically: true,
            },
          }),
        },
      );
      if (!facture.id || !facture.checkoutLink) {
        throw new Error("BTCPay : facture incomplète.");
      }
      return {
        id: facture.id,
        url: facture.checkoutLink,
        statut: statutFacture(facture.status),
        expireLe: facture.expirationTime
          ? new Date(facture.expirationTime).toISOString()
          : null,
      };
    },

    async verifierEtLireWebhook(
      payload: string,
      signature: string,
    ): Promise<EvenementCrypto> {
      const secret = env.BTCPAY_WEBHOOK_SECRET;
      if (!secret) {
        throw new Error("BTCPAY_WEBHOOK_SECRET manquant.");
      }
      const fournie = signature.replace(/^sha256=/i, "").trim();
      const attendue = createHmac("sha256", secret)
        .update(payload)
        .digest("hex");
      const a = Buffer.from(fournie, "hex");
      const b = Buffer.from(attendue, "hex");
      if (a.length !== b.length || !timingSafeEqual(a, b)) {
        throw new Error("Signature BTCPay invalide.");
      }

      const corps = JSON.parse(payload) as {
        type?: string;
        invoiceId?: string;
        metadata?: Record<string, string>;
      };
      if (!corps.invoiceId) {
        throw new Error("Webhook BTCPay sans invoiceId.");
      }

      const facture = await lireFacture(corps.invoiceId);
      const moyens = await lireMoyens(corps.invoiceId);
      const moyen =
        moyens.find((m) => nombre(m.totalPaid) > 0) ?? moyens[0] ?? {};
      const code = moyen.cryptoCode ?? moyen.paymentMethod ?? "BTC";
      const taux = String(moyen.rate ?? "0");
      const paiement = moyen.payments?.[0];
      const montantCrypto = String(
        moyen.totalPaid ?? paiement?.value ?? "0",
      );
      const fraisReseauCentimes = Math.round(
        nombre(moyen.networkFee) * nombre(taux) * 100,
      );
      const statut: EvenementCrypto["statut"] =
        corps.type === "InvoiceSettled" ||
        corps.type === "InvoicePaymentSettled" ||
        corps.type === "InvoiceProcessing"
          ? "confirme"
          : corps.type === "InvoiceExpired" || corps.type === "InvoiceInvalid"
            ? "expire"
            : "en_attente";

      return {
        factureId: corps.invoiceId,
        statut,
        actif: actifDepuisCode(code),
        reseau: reseauDepuisCode(code),
        montantCrypto,
        tauxEur: taux,
        dateTaux: new Date().toISOString().slice(0, 10),
        sourceTaux: "btcpay",
        txid: paiement?.id ?? null,
        adresse: moyen.destination ?? paiement?.destination ?? null,
        confirmations: statut === "confirme" ? 1 : 0,
        fraisReseauCentimes,
        montantEurCentimes: centimes(facture.amount),
        metadata: {
          ...(facture.metadata ?? {}),
          ...(corps.metadata ?? {}),
        },
      };
    },
  };
}
