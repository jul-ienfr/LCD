/**
 * Export mensuel d'activité par logement (spec 011, FR-016, T042).
 *
 * Une ligne par logement actif du périmètre : mois, code, nom, numéro
 * d'enregistrement, nuitées vendues, revenus d'hébergement en euros. Les
 * règles de calcul sont celles des statistiques (découpage par nuit,
 * brouillons et annulations exclus). CSV daté ; le format autorité exact
 * reste à confirmer avec le texte applicable (T002).
 */
import { ajouterJours, joursDuMois, moisCourant, moisValide } from "@/domain/calendrier";
import {
  COLONNES_ACTIVITE,
  construireLignesActivite,
} from "@/domain/export-activite";
import { filtrerParPerimetre } from "@/domain/perimetre";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleRapportsRepository } from "@/infrastructure/db/repositories/rapports-repository";
import { celluleCsv } from "@/lib/csv";
import { jourParis } from "@/lib/date-paris";
import { resoudreFiltreZone } from "@/lib/server/filtre-zone";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { tenantIdDeSession, verifierAccesApi } from "@/lib/server/session";
import type { RequestHandler } from "./$types";
import { langueRequeteApi } from "@/lib/server/langue";
import { traductionsApiInterne } from "@/lib/i18n-api-interne";

function euros(centimes: number): string {
  return (centimes / 100).toFixed(2).replace(".", ",");
}

export const GET: RequestHandler = async ({ locals, url, request, cookies }) => {
  const langue = langueRequeteApi({ request, url, cookies });
  const tApi = traductionsApiInterne(langue);
  const session = locals.session;
  const refus = verifierAccesApi(session, ["admin", "hote", "comptable"]);
  if (refus) return refus;

  const moisParam = url.searchParams.get("mois");
  const mois = moisParam && moisValide(moisParam) ? moisParam : moisCourant();
  const jours = joursDuMois(mois);
  const premier = jours[0];
  const dernier = jours[jours.length - 1];
  if (!premier || !dernier) {
    return new Response(tApi.moisInvalide, { status: 400 });
  }
  const finExclue = ajouterJours(dernier, 1);

  const tenantId = tenantIdDeSession(session!);
  const { zoneId } = await resoudreFiltreZone(url, tenantId);
  const perimetre = await perimetreDeSession(session!, tenantId);
  const [logementsBruts, reservationsBrutes] = await Promise.all([
    new DrizzleLogementRepository().listerParTenant(tenantId, zoneId),
    new DrizzleRapportsRepository().listerReservationsPeriode(
      tenantId,
      premier,
      finExclue,
      zoneId,
    ),
  ]);
  const logements = filtrerParPerimetre(perimetre, logementsBruts).filter(
    (logement) => logement.statut === "actif",
  );
  const idsLogements = new Set(logements.map((logement) => logement.id));
  const reservations = reservationsBrutes
    .filter((reservation) => idsLogements.has(reservation.logementId))
    .map((reservation) => ({
      id: reservation.id,
      logementId: reservation.logementId,
      debut: reservation.debut,
      fin: reservation.fin,
      statut: reservation.statut,
      montantCentimes: reservation.montantCentimes,
      createdAtJour: reservation.createdAt
        ? jourParis(reservation.createdAt)
        : null,
    }));

  const lignes = construireLignesActivite({
    debut: premier,
    fin: finExclue,
    logements: logements.map((logement) => ({
      id: logement.id,
      code: logement.code,
      nom: logement.nom,
      numeroEnregistrement: logement.numeroEnregistrement ?? null,
    })),
    reservations,
  });

  const tableau = [
    [...COLONNES_ACTIVITE],
    ...lignes.map((ligne) => [
      mois,
      ligne.code,
      ligne.nom,
      ligne.numeroEnregistrement ?? "",
      String(ligne.nuitees),
      euros(ligne.revenusCentimes),
    ]),
  ];
  const csv = `﻿${tableau
    .map((ligne) => ligne.map(celluleCsv).join(";"))
    .join("\r\n")}`;

  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="activite-${mois}.csv"`,
      "cache-control": "private, no-store",
    },
  });
};
