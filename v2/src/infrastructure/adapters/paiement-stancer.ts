/**
 * Adaptateur Stancer (API v2) derrière le port `Paiement` (spec 009, T184).
 *
 * Documentation vérifiée le 2026-12-07 sur docs.stancer.com :
 *  - authentification HTTP Basic, clé API comme utilisateur, mot de passe vide ;
 *  - `POST /v2/payment_intents/` (montant en centimes, `capture`, `return_url`,
 *    `metadata`, `unique_id`) renvoie `{ id, url }` vers la page hébergée ;
 *  - `POST /v2/payment_intents/{id}/capture` capture une autorisation ;
 *  - `DELETE /v2/payment_intents/{id}` annule une autorisation ;
 *  - `POST /v2/payment_intents/{id}/refund` rembourse (montant optionnel) ;
 *  - webhooks signés `Stancer-Signature: t=…,v1=…`, HMAC SHA-256 hexadécimal
 *    sur `${t}.${corps}`, horodatage à contrôler contre le rejeu.
 *
 * Limites assumées : la capture partielle n'est pas documentée sur
 * `/capture` (l'adaptateur refuse un montant différent du montant autorisé) et
 * la preuve sandbox reste à faire (T183). L'adaptateur n'est donc pas activé
 * dans `PSPS` tant que cette preuve n'existe pas.
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import type {
  EmpreinteCarte,
  EvenementPaiement,
  IntentionEmpreinte,
  Paiement,
  PaiementIntention,
  PaiementSession,
  ResultatCapture,
  ResultatRemboursement,
  SessionEmpreinte,
} from "@/application/ports/paiement";
import { ErreurMetier } from "@/domain/erreurs";
import { env } from "@/lib/env";
import { fetchAvecReessais } from "./http-retry";

interface PaymentIntentStancer {
  id?: string;
  amount?: number;
  currency?: string;
  status?: string;
  url?: string;
  payment?: string;
  metadata?: Record<string, unknown>;
}

interface RefundStancer {
  id?: string;
  amount?: number;
  status?: string;
}

interface EvenementStancer {
  id?: string;
  type?: string;
  data?: PaymentIntentStancer & {
    payment_intent?: string;
    metadata?: Record<string, unknown>;
  };
}

export interface OptionsStancer {
  apiKey?: string;
  webhookSecret?: string;
  baseUrl?: string;
  fetchImpl?: typeof fetch;
  maintenant?: () => Date;
}

function centimes(valeur: number): number {
  if (!Number.isFinite(valeur)) return 0;
  return Math.max(0, Math.min(4_294_967_295, Math.round(valeur)));
}

function descriptionStancer(valeur: string): string {
  const propre = valeur.replace(/\s+/g, " ").trim();
  if (propre.length >= 3) return propre.slice(0, 64);
  return "Réservation LCD";
}

function metadataStancer(
  metadata: Record<string, string> | undefined,
): Record<string, string> | undefined {
  if (!metadata) return undefined;
  const propre: Record<string, string> = {};
  for (const [cle, valeur] of Object.entries(metadata).slice(0, 20)) {
    if (typeof valeur === "string") propre[cle.slice(0, 40)] = valeur.slice(0, 500);
  }
  return Object.keys(propre).length > 0 ? propre : undefined;
}

function statutSession(statut: string | undefined): PaiementSession["statut"] {
  if (statut === "captured" || statut === "processing") return "payee";
  if (statut === "canceled") return "annulee";
  return "ouverte";
}

function statutRemboursement(
  statut: string | undefined,
): ResultatRemboursement["statut"] {
  if (statut === "refunded") return "rembourse";
  if (
    statut === "to_refund" ||
    statut === "refund_sent" ||
    statut === "awaiting_approval"
  ) {
    return "en_attente";
  }
  return "echec";
}

function enTeteAuth(cle: string): string {
  return `Basic ${Buffer.from(`${cle}:`, "utf8").toString("base64")}`;
}

function chainesMetadata(
  valeur: Record<string, unknown> | undefined,
): Record<string, string> {
  const sortie: Record<string, string> = {};
  for (const [cle, brut] of Object.entries(valeur ?? {})) {
    if (typeof brut === "string" || typeof brut === "number") {
      sortie[cle] = String(brut);
    }
  }
  return sortie;
}

/** Horodatage et signature v1 d'un en-tête `Stancer-Signature`. */
export function lireSignatureStancer(
  entete: string,
  maintenant: Date = new Date(),
  toleranceSecondes = 300,
): { horodatage: number; signature: string } | null {
  const morceaux = entete.split(",").map((element) => element.trim());
  const champs = new Map<string, string>();
  for (const morceau of morceaux) {
    const index = morceau.indexOf("=");
    if (index > 0) {
      champs.set(morceau.slice(0, index), morceau.slice(index + 1));
    }
  }
  const horodatage = Number(champs.get("t"));
  const signature = champs.get("v1") ?? "";
  if (!Number.isFinite(horodatage) || !/^[a-f0-9]{64}$/i.test(signature)) {
    return null;
  }
  if (Math.abs(maintenant.getTime() / 1000 - horodatage) > toleranceSecondes) {
    return null;
  }
  return { horodatage, signature: signature.toLowerCase() };
}

export function creerPaiementStancer(options: OptionsStancer = {}): Paiement {
  const cle = options.apiKey ?? env.STANCER_API_KEY;
  const secretWebhook = options.webhookSecret ?? env.STANCER_WEBHOOK_SECRET;
  const fetchImpl = options.fetchImpl ?? fetch;
  const base = (options.baseUrl ?? env.STANCER_API_URL ?? "https://api.stancer.com").replace(
    /\/+$/,
    "",
  );
  const maintenant = options.maintenant ?? (() => new Date());

  if (!cle) {
    throw new ErreurMetier(
      "FOURNISSEUR_INDISPONIBLE",
      "Stancer n'est pas configuré (STANCER_API_KEY).",
    );
  }
  const cleConfiguree: string = cle;

  async function appeler<T>(
    chemin: string,
    init: RequestInit & { idempotencyKey?: string } = {},
  ): Promise<T> {
    const entetes: Record<string, string> = {
      authorization: enTeteAuth(cleConfiguree),
      accept: "application/json",
    };
    if (init.body) entetes["content-type"] = "application/json";
    if (init.idempotencyKey) {
      entetes["Idempotency-Key"] = init.idempotencyKey.slice(0, 64);
    }
    const reponse = await fetchAvecReessais(
      `${base}${chemin}`,
      { ...init, headers: { ...entetes, ...(init.headers ?? {}) } },
      { timeoutMs: 20_000, rejouerErreurReseau: true, fetchImpl },
    );
    let donnees: unknown = null;
    try {
      donnees = await reponse.json();
    } catch {
      donnees = null;
    }
    if (!reponse.ok) {
      const message =
        (donnees as { message?: string; detail?: string } | null)?.message ??
        (donnees as { detail?: string } | null)?.detail ??
        `refus ${reponse.status}`;
      throw new ErreurMetier(
        "FOURNISSEUR_INDISPONIBLE",
        `Stancer a refusé la requête (${reponse.status}) : ${String(message).slice(0, 200)}`,
      );
    }
    return (donnees ?? {}) as T;
  }

  async function creerIntention(
    intention: PaiementIntention | (IntentionEmpreinte & { successUrl?: string }),
    capture: boolean,
  ): Promise<PaymentIntentStancer> {
    const idempotence = intention.ref.slice(0, 64);
    return appeler<PaymentIntentStancer>("/v2/payment_intents/", {
      method: "POST",
      idempotencyKey: idempotence,
      body: JSON.stringify({
        amount: centimes(intention.montantCentimes),
        currency: "eur",
        capture,
        description: descriptionStancer(
          "description" in intention
            ? intention.description
            : "Caution LCD",
        ),
        return_url: "successUrl" in intention ? intention.successUrl : undefined,
        unique_id: intention.ref.slice(0, 36),
        metadata: metadataStancer({
          ...(intention.metadata ?? {}),
          reference: intention.ref,
        }),
        methods_allowed: ["card"],
      }),
    });
  }

  return {
    async creerSession(intention: PaiementIntention): Promise<PaiementSession> {
      const resultat = await creerIntention(intention, true);
      if (!resultat.id || !resultat.url) {
        throw new ErreurMetier(
          "FOURNISSEUR_INDISPONIBLE",
          "Stancer n'a pas renvoyé de page de paiement.",
        );
      }
      return {
        id: resultat.id,
        url: resultat.url,
        statut: statutSession(resultat.status),
      };
    },

    async verifierEtLireWebhook(
      payload: string,
      signature: string,
    ): Promise<EvenementPaiement> {
      if (!secretWebhook) {
        throw new ErreurMetier(
          "FOURNISSEUR_INDISPONIBLE",
          "Stancer n'est pas configuré (STANCER_WEBHOOK_SECRET).",
        );
      }
      const lue = lireSignatureStancer(signature, maintenant());
      if (!lue) {
        throw new ErreurMetier("PAIEMENT_INVALIDE", "Signature Stancer invalide ou expirée.");
      }
      const attendu = createHmac("sha256", Buffer.from(secretWebhook, "hex"))
        .update(`${lue.horodatage}.${payload}`, "utf8")
        .digest("hex");
      const a = Buffer.from(attendu, "hex");
      const b = Buffer.from(lue.signature, "hex");
      if (a.length !== b.length || !timingSafeEqual(a, b)) {
        throw new ErreurMetier("PAIEMENT_INVALIDE", "Signature Stancer invalide.");
      }

      let evenement: EvenementStancer;
      try {
        evenement = JSON.parse(payload) as EvenementStancer;
      } catch {
        throw new ErreurMetier("PAIEMENT_INVALIDE", "Corps Stancer illisible.");
      }
      const donnees = evenement.data ?? {};
      const metadata = chainesMetadata(donnees.metadata);
      const montant = centimes(Number(donnees.amount ?? 0));
      const reference = metadata.reference ?? metadata.ref ?? "";
      const evenementId = evenement.id ?? "";
      if (!evenementId) {
        throw new ErreurMetier("PAIEMENT_INVALIDE", "Événement Stancer sans identifiant.");
      }

      if (donnees.status === "captured" || donnees.status === "processing") {
        return {
          type: "paiement_reussi",
          evenementId,
          sessionId: String(donnees.payment_intent ?? donnees.id ?? ""),
          montantCentimes: montant,
          devise: "EUR",
          reference,
          metadata,
        };
      }
      if (donnees.status === "authorized") {
        return {
          type: "empreinte",
          evenementId,
          sousType: "autorisee",
          paymentIntentId: String(donnees.id ?? ""),
          montantCentimes: montant,
          devise: "EUR",
          metadata,
        };
      }
      if (donnees.status === "canceled" && metadata.caution_id) {
        return {
          type: "empreinte",
          evenementId,
          sousType: "annulee",
          paymentIntentId: String(donnees.id ?? ""),
          montantCentimes: montant,
          devise: "EUR",
          metadata,
        };
      }
      return {
        type: "autre",
        evenementId,
        sessionId: String(donnees.payment_intent ?? donnees.id ?? ""),
        montantCentimes: montant,
        devise: "EUR",
        reference,
        metadata,
      };
    },

    async soumettrePreuvesLitige(): Promise<{ statut: string }> {
      throw new ErreurMetier(
        "FOURNISSEUR_NON_SUPPORTE",
        "Les preuves de litige Stancer ne sont pas documentées dans l'API v2 intégrée.",
      );
    },

    async creerEmpreinte(intention: IntentionEmpreinte): Promise<EmpreinteCarte> {
      const resultat = await creerIntention(intention, false);
      if (!resultat.id) {
        throw new ErreurMetier(
          "FOURNISSEUR_INDISPONIBLE",
          "Stancer n'a pas renvoyé d'intention de caution.",
        );
      }
      return {
        id: resultat.id,
        clientSecret: "",
        statut:
          resultat.status === "authorized"
            ? "requires_capture"
            : "requires_payment_method",
      };
    },

    async creerSessionEmpreinte(
      intention: IntentionEmpreinte & {
        successUrl: string;
        cancelUrl: string;
      },
    ): Promise<SessionEmpreinte> {
      const resultat = await creerIntention(intention, false);
      if (!resultat.id || !resultat.url) {
        throw new ErreurMetier(
          "FOURNISSEUR_INDISPONIBLE",
          "Stancer n'a pas renvoyé de page de caution.",
        );
      }
      return { id: resultat.id, url: resultat.url };
    },

    async capturerEmpreinte(
      empreinteId: string,
      montantCentimes?: number,
    ): Promise<ResultatCapture> {
      const intention = await appeler<PaymentIntentStancer>(
        `/v2/payment_intents/${encodeURIComponent(empreinteId)}`,
        { method: "GET" },
      );
      const autorise = centimes(Number(intention.amount ?? 0));
      if (
        montantCentimes !== undefined &&
        centimes(montantCentimes) !== autorise
      ) {
        throw new ErreurMetier(
          "FOURNISSEUR_NON_SUPPORTE",
          "Stancer ne documente pas la capture partielle : capturez le montant autorisé ou libérez l'empreinte.",
        );
      }
      const capture = await appeler<PaymentIntentStancer>(
        `/v2/payment_intents/${encodeURIComponent(empreinteId)}/capture`,
        { method: "POST", idempotencyKey: `capture-${empreinteId}` },
      );
      return {
        id: capture.id ?? empreinteId,
        montantCentimes: autorise,
        statut:
          capture.status === undefined ||
          capture.status === "captured" ||
          capture.status === "processing"
            ? "capture"
            : "echec",
      };
    },

    async annulerEmpreinte(
      empreinteId: string,
    ): Promise<{ statut: string }> {
      await appeler<PaymentIntentStancer>(
        `/v2/payment_intents/${encodeURIComponent(empreinteId)}`,
        { method: "DELETE", idempotencyKey: `cancel-${empreinteId}` },
      );
      return { statut: "annulee" };
    },

    async rembourser(
      paiementId: string,
      montantCentimes?: number,
    ): Promise<ResultatRemboursement> {
      const corps =
        montantCentimes === undefined
          ? {}
          : { amount: centimes(montantCentimes) };
      const remboursement = await appeler<RefundStancer>(
        `/v2/payment_intents/${encodeURIComponent(paiementId)}/refund`,
        {
          method: "POST",
          idempotencyKey: `refund-${paiementId}-${montantCentimes ?? "total"}`,
          body: JSON.stringify(corps),
        },
      );
      return {
        id: remboursement.id ?? paiementId,
        montantCentimes:
          remboursement.amount !== undefined
            ? centimes(remboursement.amount)
            : centimes(montantCentimes ?? 0),
        statut: statutRemboursement(remboursement.status),
      };
    },
  };
}