/**
 * Webhook Stancer (spec 009, T184).
 *
 * La signature `Stancer-Signature` est vérifiée par l'adaptateur (HMAC
 * SHA-256, horodatage borné), puis l'événement normalisé passe par le même
 * chemin de traitement et de trace que les autres paiements. Un événement
 * inconnu est acquitté sans être inventé ; un échec métier est acquitté pour
 * éviter les 15 relivraisons inutiles, un échec technique renvoie 500.
 */
import { json } from "@sveltejs/kit";
import type { EvenementPaiement } from "@/application/ports/paiement";
import { ErreurMetier } from "@/domain/erreurs";
import { creerPaiementStancer } from "@/infrastructure/adapters/paiement-stancer";
import { env } from "@/lib/env";
import { logErreur } from "@/lib/logger";
import { traiterAvecTrace } from "@/lib/server/evenements-stripe";
import type { RequestHandler } from "./$types";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

export const POST: RequestHandler = async ({ request, url, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  if (!env.STANCER_API_KEY || !env.STANCER_WEBHOOK_SECRET) {
    return json(
      { ok: false, erreur: tApi.stancerNonConfigure },
      { status: 503 },
    );
  }
  const corps = await request.text();
  if (corps.length > 1_000_000) {
    return json({ ok: false, erreur: tApi.corpsTropVolumineux }, { status: 413 });
  }
  const signature = request.headers.get("stancer-signature") ?? "";

  let evenement: EvenementPaiement;
  try {
    evenement = await creerPaiementStancer().verifierEtLireWebhook(
      corps,
      signature,
    );
  } catch (erreur) {
    logErreur("webhookStancer.signature", erreur, {});
    return json(
      { ok: false, erreur: tApi.signatureStancerInvalide },
      { status: 400 },
    );
  }

  try {
    const resultat = await traiterAvecTrace(evenement);
    if (resultat.deja) {
      return json({ received: true, ignored: true, deja: true });
    }
    return json({ received: true, ...(resultat.traitement?.reponse ?? {}) });
  } catch (erreur) {
    if (erreur instanceof ErreurMetier) {
      logErreur("webhookStancerMetier", erreur, {
        evenementId: evenement.evenementId,
      });
      return json({ received: true, ignored: true });
    }
    logErreur("webhookStancer", erreur, { evenementId: evenement.evenementId });
    return json(
      { ok: false, erreur: tApi.traitementWebhookEchec },
      { status: 500 },
    );
  }
};