import { json } from "@sveltejs/kit";
import { ErreurMetier } from "@/domain/erreurs";
import { TraiterPaiementCrypto } from "@/application/use-cases/traiter-paiement-crypto";
import { creerPaiementBtcpay } from "@/infrastructure/adapters/paiement-btcpay";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleEcheancesPaiementRepository } from "@/infrastructure/db/repositories/echeances-paiement-repository";
import { DrizzleFactureRepository } from "@/infrastructure/db/repositories/facture-repository";
import { DrizzlePaiementRepository } from "@/infrastructure/db/repositories/paiement-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { env } from "@/lib/env";
import { emettreEvenement } from "@/lib/evenements";
import { logErreur } from "@/lib/logger";
import type { RequestHandler } from "./$types";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

/**
 * Webhook BTCPay. L'idempotence est portée par la référence
 * `btcpay-<invoiceId>` (unique par tenant), pas par un identifiant d'événement.
 */
export const POST: RequestHandler = async ({ request, url, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  if (
    !env.BTCPAY_URL ||
    !env.BTCPAY_STORE_ID ||
    !env.BTCPAY_API_KEY ||
    !env.BTCPAY_WEBHOOK_SECRET
  ) {
    return json({ ok: false, erreur: tApi.btcpayNonConfigure }, { status: 503 });
  }

  const payload = await request.text();
  const signature = request.headers.get("btcpay-sig") ?? "";

  let evenement;
  try {
    evenement = await creerPaiementBtcpay().verifierEtLireWebhook(
      payload,
      signature,
    );
  } catch (error) {
    logErreur("webhookBtcpaySignature", error, {});
    return json(
      { ok: false, erreur: tApi.webhookBtcpayInvalide },
      { status: 400 },
    );
  }

  if (evenement.statut !== "confirme") {
    return json({ received: true, ignored: true, statut: evenement.statut });
  }

  try {
    const resultat = await new TraiterPaiementCrypto(
      new DrizzlePaiementRepository(),
      new DrizzleFactureRepository(),
      new DrizzleEcheancesPaiementRepository(),
    ).executer(evenement);

    const tenantId = evenement.metadata.tenant_id;
    if (tenantId && !resultat.ignore) {
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: "btcpay",
          action: "paiement.crypto",
          cible: resultat.paiement.id,
          ref: resultat.paiement.ref,
          payload: {
            factureId: evenement.metadata.facture_id ?? null,
            echeanceId: evenement.metadata.echeance_id ?? null,
            factureCryptoId: evenement.factureId,
            actif: evenement.actif,
            reseau: evenement.reseau,
            montantCrypto: evenement.montantCrypto,
            tauxEur: evenement.tauxEur,
            montantCentimes: evenement.montantEurCentimes,
            txid: evenement.txid,
          },
        }),
      );
      await emettreEvenement(tenantId, "paiement.created", {
        paiementId: resultat.paiement.id,
        factureId: evenement.metadata.facture_id ?? null,
        echeanceId: evenement.metadata.echeance_id ?? null,
        montantCentimes: evenement.montantEurCentimes,
        actif: evenement.actif,
        mode: "crypto",
      });
    }

    return json({ received: true, ignore: resultat.ignore });
  } catch (error) {
    if (error instanceof ErreurMetier) {
      logErreur("webhookBtcpayMetier", error, {
        factureCryptoId: evenement.factureId,
      });
      return json({ ok: false, erreur: error.message }, { status: 422 });
    }
    logErreur("webhookBtcpay", error, { factureCryptoId: evenement.factureId });
    return json({ ok: false }, { status: 500 });
  }
};
