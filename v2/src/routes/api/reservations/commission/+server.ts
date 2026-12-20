/**
 * Renseigne la commission et les frais de canal d'une réservation.
 *
 * Utilisé par les imports OTA ou par le staff pour corriger un montant connu
 * après coup. Le rapport calcule ensuite un CA net par canal sans supposer de
 * taux. Les montants sont en centimes entiers.
 */
import { json } from "@sveltejs/kit";
import { withTenant } from "@/infrastructure/db/client";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { auditLogs } from "@/infrastructure/db/schema";
import { peutVoirLogement } from "@/domain/perimetre";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import { langueRequete } from "@/lib/server/langue";
import { traductionsFinance } from "@/lib/i18n-finance";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";
import type { RequestHandler } from "./$types";

function entierPositif(valeur: unknown): number | null {
  return Number.isInteger(valeur) && (valeur as number) >= 0
    ? (valeur as number)
    : null;
}

export const POST: RequestHandler = async (event) => {
  const langue = langueRequete(event);
  const tApi = traductionsApiInterne(langue);
  const t = traductionsFinance(langue);
  const session = requireRole(event, ["admin", "hote", "comptable"]);
  const tenantId = tenantIdDeSession(session);

  let corps: unknown;
  try {
    corps = await event.request.json();
  } catch {
    return json({ ok: false, erreur: tApi.jsonInvalide }, { status: 400 });
  }
  const donnees = corps as Record<string, unknown>;
  const ref = typeof donnees.ref === "string" ? donnees.ref.trim() : "";
  const commission = entierPositif(donnees.commissionCanalCentimes);
  const frais = entierPositif(donnees.fraisCanalCentimes);
  if (!ref || commission === null || frais === null) {
    return json(
      {
        ok: false,
        erreur:
          tApi.commissionParametresRequis,
      },
      { status: 400 },
    );
  }

  const reservation = await new DrizzleReservationRepository().trouverParRef(
    tenantId,
    ref,
  );
  if (!reservation) {
    return json({ ok: false, erreur: t.errReservationIntrouvable }, { status: 404 });
  }
  const perimetre = await perimetreDeSession(session, tenantId);
  if (!peutVoirLogement(perimetre, reservation.logementId)) {
    return json({ ok: false, erreur: t.errReservationIntrouvable }, { status: 404 });
  }

  const modifiee =
    await new DrizzleReservationRepository().mettreAJourCommissionCanal(
      tenantId,
      ref,
      commission,
      frais,
    );
  if (!modifiee) {
    return json({ ok: false, erreur: t.errReservationIntrouvable }, { status: 404 });
  }

  await withTenant(tenantId, (tx) =>
    tx.insert(auditLogs).values({
      tenantId,
      qui: session.user.email,
      action: "reservation.commission_canal",
      cible: ref,
      ref,
      payload: {
        commissionCanalCentimes: commission,
        fraisCanalCentimes: frais,
      },
    }),
  );

  return json({ ok: true, ref, commissionCanalCentimes: commission, fraisCanalCentimes: frais });
};
