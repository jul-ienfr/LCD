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
import { ajusterProlongationParExtras } from "@/domain/ha/prolongation-extras";
import { fenetreSejour } from "@/domain/ha/fenetre";
import { withTenant } from "@/infrastructure/db/client";
import { auditLogs } from "@/infrastructure/db/schema";
import { DrizzleBlocageRepository } from "@/infrastructure/db/repositories/blocage-repository";
import { DrizzleDemandesExtraRepository } from "@/infrastructure/db/repositories/demandes-extra-repository";
import { DrizzleAccesSerrureRepository } from "@/infrastructure/db/repositories/guides-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { DrizzleTarifRepository } from "@/infrastructure/db/repositories/tarif-repository";
import {
  requireSession,
  tenantIdDeSession,
  verifierAccesApi,
} from "@/lib/server/session";
import { verifierTokenVoyageur } from "@/lib/voyageur-token";
import { logErreur } from "@/lib/logger";
import { clotureDeSejour } from "@/lib/server/cloture-sejour";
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
  if (reservation.statut === "terminee") {
    return json({ erreur: "sejour_termine" }, { status: 409 });
  }

  const logement = await new DrizzleLogementRepository().trouverParId(
    tenantId,
    logementId,
  );
  if (!logement) return json({ erreur: "logement_introuvable" }, { status: 404 });

  // FR-010 : après `valideA` (départ effectif inclus), on ne prolonge plus un
  // séjour : il faut une nouvelle réservation. La fenêtre est recalculée ici,
  // jamais lue d'un cache (D3). Avant l'arrivée, la prolongation reste
  // possible — seule la borne de fin compte.
  const cloture = await clotureDeSejour(tenantId, reservationId);
  const fenetre = fenetreSejour({
    reservation: {
      debut: reservation.debut,
      fin: reservation.fin,
      statut: reservation.statut,
    },
    logement: {
      checkinHeure: logement.checkinHeure,
      checkoutHeure: logement.checkoutHeure,
    },
    cloture,
  });
  const maintenant = new Date().toISOString();
  if (maintenant > fenetre.valideA) {
    return json({ erreur: "sejour_termine", fenetre }, { status: 409 });
  }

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

    // T024 — un départ tardif déjà facturé est déduit, jamais facturé deux
    // fois ; une demande non facturée est remplacée par la prolongation.
    const extras = await new DrizzleDemandesExtraRepository().listerParReservation(
      tenantId,
      reservationId,
    );
    const ajustement = ajusterProlongationParExtras(
      calcul.montantAjouteCentimes,
      extras,
    );
    const calculAjuste = {
      ...calcul,
      montantAjouteCentimes: ajustement.montantAjouteCentimes,
      creditDepartTardifCentimes: ajustement.creditDepartTardifCentimes,
      extrasRemplaces: ajustement.extrasARefuser.length,
    };

    if (apercu) {
      return json({ apercu: true, finActuelle, nouvelleFin, ...calculAjuste }, { status: 200 });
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

    // FR-009 : les codes de serrure déjà posés portent leur propre fenêtre.
    // Sans cette écriture, le voyageur prolongé serait bloqué à l'ancien
    // départ, alors que sa réservation continue. Les codes révoqués ne sont
    // jamais ressuscités.
    let accesEtendus = 0;
    try {
      const nouvelleFenetre = fenetreSejour({
        reservation: {
          debut: reservation.debut,
          fin: nouvelleFin,
          statut: reservation.statut,
        },
        logement,
        cloture: null,
      });
      accesEtendus = await new DrizzleAccesSerrureRepository().etendreFenetre(
        tenantId,
        reservationId,
        nouvelleFenetre.valideA,
        { par: acteur },
      );
    } catch (erreur) {
      // La réservation est déjà écrite : on ne rend pas la prolongation
      // « échouée » à cause de la serrure, mais on ne le cache pas non plus.
      logErreur("sejours.prolonger.acces", erreur, { tenantId, reservationId });
    }

    // Les demandes de départ tardif non facturées sont refusées avec un
    // motif lisible : sans cela elles resteraient à traiter alors que leur
    // objet a disparu.
    const demandes = new DrizzleDemandesExtraRepository();
    for (const id of ajustement.extrasARefuser) {
      await demandes.marquerStatut(tenantId, id, "refusee", {
        par: acteur,
        motifRefus: "Remplacée par une prolongation du séjour.",
      });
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
          montantAjouteCentimes: calculAjuste.montantAjouteCentimes,
          creditDepartTardifCentimes: calculAjuste.creditDepartTardifCentimes,
          extrasRemplaces: calculAjuste.extrasRemplaces,
          accesEtendus,
          politique: calcul.politique,
          logementId,
        },
      }),
    );

    return json(
      { apercu: false, reservation: miseAJour, finActuelle, nouvelleFin, ...calculAjuste, accesEtendus },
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
