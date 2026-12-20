import { json } from "@sveltejs/kit";
import { DrizzleEcheancesPaiementRepository } from "@/infrastructure/db/repositories/echeances-paiement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { DrizzleTenantRepository } from "@/infrastructure/db/repositories/tenant-repository";
import { creerPaiementBtcpay } from "@/infrastructure/adapters/paiement-btcpay";
import { creerPaiementStripe } from "@/infrastructure/adapters/paiement-stripe";
import { env } from "@/lib/env";
import { logErreur } from "@/lib/logger";
import { pspActifs } from "@/lib/server/psp-actifs";
import { langueRequetePublique } from "@/lib/server/langue";
import {
  traductionsReservation,
  type TraductionsReservation,
} from "@/lib/i18n/public/reservation";
import type { Psp } from "@/lib/psp";
import type { RequestHandler } from "./$types";

/**
 * Crée une session Stripe Checkout pour la prochaine échéance due.
 * Le webhook `/api/webhooks/stripe` marque ensuite l'échéance payée.
 */
export const POST: RequestHandler = async (event) => {
  const { params, url, request } = event;
  const t = traductionsReservation(langueRequetePublique(event));
  const ref = params.ref?.trim();
  if (!ref) return json({ ok: false, erreur: t.erreurReferenceManquante }, { status: 400 });

  const corps = await lireCorps(request);
  const fournisseur = (
    corps.fournisseur ??
    url.searchParams.get("psp") ??
    "stripe"
  ).trim();
  if (fournisseur === "stripe" && !env.STRIPE_SECRET_KEY) {
    return json(
      { ok: false, erreur: t.erreurPaiementCarteNonConfigureCheckout },
      { status: 503 },
    );
  }
  if (fournisseur === "btcpay" && (!env.BTCPAY_URL || !env.BTCPAY_STORE_ID || !env.BTCPAY_API_KEY)) {
    return json(
      { ok: false, erreur: t.erreurPaiementCryptoNonConfigureCheckout },
      { status: 503 },
    );
  }
  if (!pspActifs().includes(fournisseur as Psp)) {
    return json(
      { ok: false, erreur: t.erreurMoyenPaiementIndisponible },
      { status: 501 },
    );
  }

  const slug = (corps.tenant ?? url.searchParams.get("tenant") ?? "").trim();
  if (!slug) {
    return json({ ok: false, erreur: t.erreurTenantManquant }, { status: 400 });
  }

  try {
    const tenant = await new DrizzleTenantRepository().trouverParSlug(slug);
    if (!tenant || tenant.statut !== "actif" || tenant.ventesSuspendues) {
      return json({ ok: false, erreur: t.siteIndisponible }, { status: 404 });
    }

    const reservation = await new DrizzleReservationRepository().trouverParRef(
      tenant.id,
      ref,
    );
    if (!reservation) {
      return json({ ok: false, erreur: t.erreurReservationInconnue }, { status: 404 });
    }

    const echeances = await new DrizzleEcheancesPaiementRepository()
      .listerParReservation(tenant.id, reservation.id);
    const aPayer = echeances.find(
      (echeance) => echeance.statut === "a_payer" && echeance.montantCentimes > 0,
    );
    if (!aPayer) {
      return json(
        { ok: false, erreur: t.erreurAucuneEcheanceAPayer },
        { status: 409 },
      );
    }

    const successUrl = `${url.origin}/reserver/${encodeURIComponent(ref)}?tenant=${encodeURIComponent(slug)}&paiement=ok`;
    const metadata = {
      tenant_id: tenant.id,
      echeance_id: aPayer.id,
      reservation_id: reservation.id,
    };

    if (fournisseur === "btcpay") {
      const facture = await creerPaiementBtcpay().creerFacture({
        ref: aPayer.id,
        montantCentimes: aPayer.montantCentimes,
        devise: "EUR",
        description: libelleEcheance(aPayer.type, t),
        redirectUrl: successUrl,
        metadata,
      });
      return json({
        ok: true,
        url: facture.url,
        factureId: facture.id,
        fournisseur: "btcpay",
      });
    }

    const session = await creerPaiementStripe().creerSession({
      ref: aPayer.id,
      montantCentimes: aPayer.montantCentimes,
      devise: "EUR",
      description: libelleEcheance(aPayer.type, t),
      emailClient: reservation.clientEmail ?? undefined,
      successUrl,
      cancelUrl: `${url.origin}/reserver/${encodeURIComponent(ref)}?tenant=${encodeURIComponent(slug)}&paiement=annule`,
      metadata,
    });

    return json({
      ok: true,
      url: session.url,
      sessionId: session.id,
      fournisseur: "stripe",
    });
  } catch (erreur) {
    logErreur("reserver.checkout", erreur, { ref, slug });
    return json(
      { ok: false, erreur: t.erreurPaiementIndisponible },
      { status: 502 },
    );
  }
};

async function lireCorps(request: Request): Promise<Record<string, string>> {
  const type = request.headers.get("content-type") ?? "";
  try {
    if (type.includes("application/json")) {
      const donnees = (await request.json()) as Record<string, unknown>;
      return Object.fromEntries(
        Object.entries(donnees).map(([cle, valeur]) => [cle, String(valeur ?? "")]),
      );
    }
    const donnees = await request.formData();
    return Object.fromEntries(
      [...donnees.entries()].map(([cle, valeur]) => [cle, String(valeur)]),
    );
  } catch {
    return {};
  }
}

function libelleEcheance(
  type: string,
  t: TraductionsReservation,
): string {
  if (type === "acompte") return t.echeanceTypeAcompte;
  if (type === "solde") return t.echeanceTypeSolde;
  if (type === "caution") return t.echeanceTypeCaution;
  return t.titreSejour;
}
