import {
  calculerReleveDirect,
  type AssignationReleveDirect,
} from "@/application/calculer-releve-direct";
import {
  ajouterJours,
  joursDuMois,
  moisCourant,
  moisEnFrancais,
  moisValide,
} from "@/domain/calendrier";
import { imputationDepenseValide } from "@/domain/depense";
import { genererReleveProprietairePdf } from "@/infrastructure/adapters/pdf-releve-proprietaire";
import { DrizzleLogementProprietaireRepository } from "@/infrastructure/db/repositories/logement-proprietaire-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleRapportsRepository } from "@/infrastructure/db/repositories/rapports-repository";
import { DrizzleReservationRepository } from "@/infrastructure/db/repositories/reservation-repository";
import { filtrerParPerimetre } from "@/domain/perimetre";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { requireRole, tenantIdDeSession } from "@/lib/server/session";
import { resoudreFiltreZone } from "@/lib/server/filtre-zone";
import type { RequestHandler } from "./$types";
import { langueRequete } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

export const GET: RequestHandler = async (event) => {
  const langue = langueRequete(event);
  const tApi = traductionsApiInterne(langue);
  const session = requireRole(event, ["proprietaire", "admin", "hote"]);
  const tenantId = tenantIdDeSession(session);
  const { zoneId } = await resoudreFiltreZone(event.url, tenantId);
  const demande = event.url.searchParams.get("mois");
  const mois = demande && moisValide(demande) ? demande : moisCourant();
  const estProprietaire = session.user.role === "proprietaire";
  const logementProprietaireRepository =
    new DrizzleLogementProprietaireRepository();

  // Propriétaire : ses mandats. Staff : son périmètre — un hôte restreint
  // n'exporte pas les relevés du parc entier.
  const logements = estProprietaire
    ? await logementProprietaireRepository.listerLogements(
        tenantId,
        session.user.id,
        zoneId,
      )
    : filtrerParPerimetre(
        await perimetreDeSession(session, tenantId),
        await new DrizzleLogementRepository().listerParTenant(tenantId, zoneId),
      );
  const ids = new Set(logements.map((logement) => logement.id));
  const assignations = (
    await logementProprietaireRepository.listerAssignations(tenantId)
  )
    .filter(
      (assignation) =>
        ids.has(assignation.logementId) &&
        (!estProprietaire || assignation.userId === session.user.id),
    )
    .map<AssignationReleveDirect>((assignation) => ({
      logementId: assignation.logementId,
      userId: assignation.userId,
      commissionBp: estProprietaire ? assignation.commissionBp : 0,
      chargesMensuellesCentimes: estProprietaire
        ? assignation.chargesMensuellesCentimes
        : 0,
    }));

  const jours = joursDuMois(mois);
  const premier = jours[0];
  const dernier = jours[jours.length - 1];
  if (!premier || !dernier) {
    return new Response(tApi.moisInvalide, { status: 400 });
  }

  const reservations = (
    await new DrizzleReservationRepository().listerParMois(
      tenantId,
      premier,
      ajouterJours(dernier, 1),
      zoneId,
    )
  ).filter((reservation) => ids.has(reservation.logementId));
  const depenses = (
    await new DrizzleRapportsRepository().listerDepensesPeriode(
      tenantId,
      premier,
      dernier,
    )
  ).flatMap((depense) =>
    imputationDepenseValide(depense.imputation)
      ? [{ ...depense, imputation: depense.imputation }]
      : [],
  );
  const resultat = calculerReleveDirect({
    logements,
    reservations,
    assignations,
    depenses,
    premierJour: premier,
    dernierJour: dernier,
  });

  const pdf = await genererReleveProprietairePdf({
    proprietaire: estProprietaire
      ? session.user.name
      : "Vue staff · tous les logements",
    moisLabel: moisEnFrancais(mois),
    lignes: resultat.lignes,
    totalCaCentimes: resultat.totalCaCentimes,
    totalCommissionCentimes: resultat.totalCommissionCentimes,
    totalChargesCentimes: resultat.totalChargesCentimes,
    totalNetCentimes: resultat.totalNetCentimes,
  });

  return new Response(Buffer.from(pdf), {
    headers: {
      "content-type": "application/pdf",
      "content-disposition": `attachment; filename="releve-${mois}.pdf"`,
      "cache-control": "private, no-store",
    },
  });
};
