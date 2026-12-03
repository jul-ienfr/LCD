/**
 * POST /api/sejours/prolonger — extension du séjour (spec 008, T022).
 *
 * Règle du métier : **automatique si les dates sont libres**, sauf si un
 * blocage a été posé (`409 blocage`). Le prix suit la politique du logement.
 *
 * `?apercu=1` rend le calcul SANS RIEN ÉCRIRE : le voyageur voit le prix, puis
 * accepte ou refuse. Un refus laisse la fenêtre inchangée. C'est ce qui rend
 * `pleine_nuit` défendable — on n'impose pas un montant découvert après coup.
 *
 * Le jeton du voyageur ne change pas : c'est la FENÊTRE, recalculée à chaque
 * requête depuis la réservation, qui s'allonge (SC-004).
 */

import { json } from "@sveltejs/kit";
import { ErreurMetier } from "@/domain/erreurs";
import { calculerProlongation, nuitsEntre } from "@/domain/ha/politique-tarifaire";
import { withTenant } from "@/infrastructure/db/client";
import { auditLogs } from "@/infrastructure/db/schema";
import { DrizzleBlocageRepository } from "@/infrastructure/db/repositories/blocage-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { DrizzleTarifRepository } from "@/infrastructure/db/repositories/tarif-repository";
import {
  requireSession,
  tenantIdDeSession,
  verifierAccesApi,
} from "@/lib/server/session";
import { verifierTokenVoyageur } from "@/lib/voyageur-token";
import type { RequestHandler } from "./$types";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const JOUR = /^\d{4}-\d{2}-\d{2}$/;

export const POST: RequestHandler = async (event) => {
  const { request, url, locals } = event;

  let corps: Record<string, unknown> = {};
  try {
    corps = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ erreur: "corps_invalide" }, { status: 400 });
  }

  const token = url.searchParams.get("t") ?? "";
  const apercu = url.searchParams.get("apercu") === "1";

  let tenantId: string;
  let reservationId: string;
  let logementId: string;
  let acteur: string;

  if (token) {
    const payload = verifierTokenVoyageur(token);
    if (!payload) return json({ erreur: "jeton_invalide" }, { status: 401 });
    tenantId = payload.tenantId;
    reservationId = payload.reservationId;
    logementId = payload.logementId;
    acteur = `voyageur:${payload.reservationId}`;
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
  }

  const nouvelleFin = typeof corps.nouvelleFin === "string" ? corps.nouvelleFin : "";
  if (!JOUR.test(nouvelleFin)) {
    return json({ erreur: "date_invalide" }, { status: 400 });
  }

  const reservations = new DrizzleReservationRepository();
  const reservation = await reservations.trouverParId(tenantId, reservationId);
  if (!reservation || reservation.logementId !== logementId) {
    return json({ erreur: "sejour_introuvable" }, { status: 404 });
  }
  if (reservation.statut === "annulee") {
    return json({ erreur: "sejour_annule" }, { status: 409 });
  }

  const logement = await new DrizzleLogementRepository().trouverParId(
    tenantId,
    logementId,
  );
  if (!logement) return json({ erreur: "logement_introuvable" }, { status: 404 });

  // `reservation.fin` est le départ prévu (AAAA-MM-JJ, exclusif) : c'est lui
  // qui borne la prolongation. Une clôture réelle la raccourcit, elle ne
  // l'étend jamais.
  const finActuelle = reservation.fin;
  if (nouvelleFin <= finActuelle) {
    return json({ erreur: "pas_dextension" }, { status: 400 });
  }

  // Un blocage sur les dates visées bloque la prolongation — y compris en
  // aperçu, sinon l'écran promettrait une nuit refusée au moment d'écrire.
  const chevauche = await new DrizzleBlocageRepository().chevauche(
    tenantId,
    logementId,
    finActuelle,
    nouvelleFin,
  );
  if (chevauche) {
    return json({ erreur: "blocage" }, { status: 409 });
  }

  // Prix de chaque nuit ajoutée, indexé par date. Une date sans tarif fera
  // échouer le calcul en `PRIX_INDISPONIBLE` : on ne reporte jamais le prix
  // d'une autre nuit.
  const tarifs = await new DrizzleTarifRepository().listerParMois(
    tenantId,
    logementId,
    finActuelle,
    nouvelleFin,
  );
  const prixGrille = new Map(
    tarifs.map((tarif) => [tarif.date, tarif.prixCentimes]),
  );

  try {
    const calcul = calculerProlongation({
      reservation: {
        debut: reservation.debut,
        fin: finActuelle,
        montantCentimes: reservation.montantCentimes,
      },
      logement: {
        prolongationPolitique: logement.prolongationPolitique,
        prolongationRemiseBp: logement.prolongationRemiseBp,
      },
      nuitsSupplementaires: nuitsEntre(finActuelle, nouvelleFin),
      prixGrille,
    });

    if (apercu) {
      return json({ apercu: true, finActuelle, nouvelleFin, ...calcul }, { status: 200 });
    }

    const miseAJour = await reservations.deplacer(
      tenantId,
      reservationId,
      reservation.debut,
      nouvelleFin,
    );
    if (!miseAJour) {
      return json({ erreur: "prolongation_impossible" }, { status: 500 });
    }

    await withTenant(tenantId, (tx) =>
      tx.insert(auditLogs).values({
        tenantId,
        qui: acteur,
        action: "sejour.prolonger",
        cible: reservationId,
        ref: reservation.ref,
        payload: {
          finActuelle,
          nouvelleFin,
          nuits: calcul.nuits,
          montantAjouteCentimes: calcul.montantAjouteCentimes,
          politique: calcul.politique,
          logementId,
        },
      }),
    );

    return json(
      { apercu: false, reservation: miseAJour, finActuelle, nouvelleFin, ...calcul },
      { status: 200 },
    );
  } catch (erreur) {
    if (erreur instanceof ErreurMetier) {
      const status =
        erreur.code === "PRIX_INDISPONIBLE" || erreur.code === "PROLONGATION_INVALIDE"
          ? 400
          : 409;
      return json({ erreur: erreur.code, message: erreur.message }, { status });
    }
    return json({ erreur: "prolongation_impossible" }, { status: 500 });
  }
};
