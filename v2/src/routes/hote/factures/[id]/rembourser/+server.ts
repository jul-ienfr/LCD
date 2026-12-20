/**
 * Remboursement d'un paiement (T046).
 *
 * Endpoint programmatique : le formulaire de la facture passe par l'action
 * `?/rembourser`, mais cet endpoint permet un remboursement scripté ou depuis
 * une intégration, avec la même règle métier et le même audit.
 */
import { json } from "@sveltejs/kit";
import { RembourserPaiement } from "@/application/use-cases/rembourser-paiement";
import { ErreurMetier } from "@/domain/erreurs";
import { creerPaiementStripe } from "@/infrastructure/adapters/paiement-stripe";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzlePaiementRepository } from "@/infrastructure/db/repositories/paiement-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { env } from "@/lib/env";
import { traductionsFactures } from "@/lib/i18n-factures";
import { logErreur } from "@/lib/logger";
import { langueRequete } from "@/lib/server/langue";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import type { RequestHandler } from "./$types";

const ROLES = ["admin", "hote", "comptable"] as const;

export const POST: RequestHandler = async (event) => {
  const session = requireRole(event, ROLES);
  const tenantId = tenantIdDeSession(session);
  const langue = langueRequete(event);
  const t = traductionsFactures(langue);

  let corps: Record<string, unknown> = {};
  const type = event.request.headers.get("content-type") ?? "";
  if (type.includes("application/json")) {
    corps = (await event.request.json()) as Record<string, unknown>;
  } else {
    const donnees = await event.request.formData();
    corps = Object.fromEntries(donnees.entries());
  }

  const paiementId = String(corps.paiementId ?? "").trim();
  const motif = String(corps.motif ?? "").trim();
  const ref = String(corps.ref ?? "").trim() || `remb-${crypto.randomUUID()}`;
  const montantCentimes = Number(
    corps.montantCentimes ?? corps.montantEuros,
  );
  if (!paiementId || !Number.isInteger(montantCentimes) || montantCentimes <= 0) {
    return json(
      { ok: false, message: t.apiParametresRequis },
      { status: 400 },
    );
  }

  try {
    const port = env.STRIPE_SECRET_KEY ? creerPaiementStripe() : undefined;
    const resultat = await new RembourserPaiement(
      new DrizzlePaiementRepository(),
      port,
    ).executer({
      tenantId,
      paiementId,
      montantCentimes,
      ref,
      motif,
    });

    if (!resultat.dejaRembourse) {
      await withTenant(tenantId, (tx) =>
        tx.insert(auditLogs).values({
          tenantId,
          qui: session.user.email,
          action: "paiement.remboursement",
          cible: resultat.remboursement.id,
          ref: resultat.remboursement.ref,
          payload: {
            factureId: event.params.id,
            paiementId,
            montantCentimes: resultat.remboursement.montantCentimes,
            motif,
          },
        }),
      );
    }

    return json({
      ok: true,
      dejaRembourse: resultat.dejaRembourse,
      remboursement: {
        id: resultat.remboursement.id,
        ref: resultat.remboursement.ref,
        montantCentimes: resultat.remboursement.montantCentimes,
      },
    });
  } catch (error) {
    if (error instanceof ErreurMetier) {
      return json({ ok: false, message: error.message }, { status: 400 });
    }
    logErreur("factures.rembourser.api", error, { tenantId });
    return json(
      { ok: false, message: t.remboursementEchec },
      { status: 500 },
    );
  }
};
