/**
 * POST /api/sejours/cloturer — départ réel constaté (spec 008, T020).
 *
 * Trois acteurs peuvent clôturer : le voyageur (son séjour), le gestionnaire,
 * l'administrateur. Le propriétaire n'a pas la main : il n'est pas sur place,
 * et un départ déclaré à tort couperait l'accès d'un voyageur encore présent.
 *
 * Effet : la fenêtre se raccourcit à l'instant signalé (`clotures_sejour`, lue
 * par `fenetreSejour`), et les accès serrure de la réservation sont révoqués.
 * La LECTURE reste ouverte : le voyageur garde son guide et ses factures.
 *
 * Un appel ultérieur CORRIGE la clôture, il n'en crée pas une seconde :
 * `onConflictDoUpdate` sur `reservation_id`.
 */

import { json } from "@sveltejs/kit";
import { ErreurMetier } from "@/domain/erreurs";
import { withTenant } from "@/infrastructure/db/client";
import { auditLogs } from "@/infrastructure/db/schema";
import { DrizzleAccesSerrureRepository } from "@/infrastructure/db/repositories/guides-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { enregistrerCloture } from "@/lib/server/cloture-sejour";
import {
  requireSession,
  tenantIdDeSession,
  verifierAccesApi,
} from "@/lib/server/session";
import { verifierTokenVoyageur } from "@/lib/voyageur-token";
import type { RequestHandler } from "./$types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type MotifCloture = "voyageur" | "gestionnaire" | "admin";

function motifDeRole(role: string | null | undefined): MotifCloture | null {
  const brut = role ?? "";
  if (brut === "super_admin" || brut === "admin") return "admin";
  if (brut === "hote" || brut === "operateur") return "gestionnaire";
  return null;
}

export const POST: RequestHandler = async (event) => {
  const { request, url, locals } = event;

  let corps: Record<string, unknown> = {};
  try {
    corps = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ erreur: "corps_invalide" }, { status: 400 });
  }

  // Deux voies d'identité, jamais mélangées.
  const token = url.searchParams.get("t") ?? "";
  let tenantId: string;
  let reservationId: string;
  let logementId: string;
  let acteur: string;
  let motif: MotifCloture;

  if (token) {
    const payload = verifierTokenVoyageur(token);
    if (!payload) return json({ erreur: "jeton_invalide" }, { status: 401 });
    tenantId = payload.tenantId;
    reservationId = payload.reservationId;
    logementId = payload.logementId;
    acteur = `voyageur:${payload.reservationId}`;
    motif = "voyageur";
  } else {
    const refus = verifierAccesApi(locals.session, ["admin", "hote", "operateur"]);
    if (refus) return refus;
    const session = requireSession(event);
    tenantId = tenantIdDeSession(session);
    const voulu = typeof corps.reservationId === "string" ? corps.reservationId : "";
    const vouluLogement = typeof corps.logementId === "string" ? corps.logementId : "";
    if (!UUID.test(voulu) || !UUID.test(vouluLogement)) {
      return json({ erreur: "corps_invalide" }, { status: 400 });
    }
    reservationId = voulu;
    logementId = vouluLogement;
    acteur = session.user.email ?? session.user.id;
    const deduit = motifDeRole(session.user.role);
    if (!deduit) return json({ erreur: "hors_role" }, { status: 403 });
    motif = deduit;
  }

  const reservations = new DrizzleReservationRepository();
  const reservation = await reservations.trouverParId(tenantId, reservationId);
  // Le jeton ne peut clôturer que SON séjour ; un staff, un séjour du tenant.
  if (!reservation || reservation.logementId !== logementId) {
    return json({ erreur: "sejour_introuvable" }, { status: 404 });
  }
  if (reservation.statut === "annulee") {
    return json({ erreur: "sejour_annule" }, { status: 409 });
  }

  // L'instant est le fait constaté. Un `finReelle` futur est un départ prévu,
  // pas un départ : on le refuse plutôt que de fermer une fenêtre en avance.
  const demandeFin = typeof corps.finReelle === "string" ? corps.finReelle : "";
  const finReelle = demandeFin ? new Date(demandeFin) : new Date();
  if (Number.isNaN(finReelle.getTime())) {
    return json({ erreur: "date_invalide" }, { status: 400 });
  }
  if (finReelle.getTime() > Date.now() + 60_000) {
    return json({ erreur: "date_future" }, { status: 400 });
  }

  try {
    const cloture = await enregistrerCloture({
      tenantId,
      reservationId,
      finReelle,
      acteur,
      motif,
    });

    const acces = new DrizzleAccesSerrureRepository();
    const actifs = await acces.listerParReservation(tenantId, reservationId);
    let accesRevoques = 0;
    for (const ligne of actifs) {
      if (ligne.statut !== "actif") continue;
      const revoque = await acces.revoquer(tenantId, ligne.id, { par: acteur });
      if (revoque) accesRevoques += 1;
    }

    await withTenant(tenantId, (tx) =>
      tx.insert(auditLogs).values({
        tenantId,
        qui: acteur,
        action: "sejour.cloturer",
        cible: reservationId,
        ref: reservation.ref,
        payload: {
          finReelle: cloture.finReelle,
          motif,
          accesRevoques,
          logementId,
        },
      }),
    );

    return json(
      { cloture, accesRevoques, logementId, reservationId },
      { status: 200 },
    );
  } catch (erreur) {
    if (erreur instanceof ErreurMetier) {
      return json({ erreur: erreur.code, message: erreur.message }, { status: 409 });
    }
    return json({ erreur: "cloture_impossible" }, { status: 500 });
  }
};
