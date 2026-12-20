/**
 * Export CSV des statistiques par logement : occupation, ADR, RevPAR, CA,
 * coûts connus (ménage, dépenses), commission, charges et net.
 *
 * Même périmètre et même période que l'écran `/hote/rapports` :
 * `?debut=…&fin=…` ou `?mois=AAAA-MM`, plus `?zone=…`.
 */
import { ajouterJours, nuitsEntre } from "@/domain/calendrier";
import { montantCommission } from "@/domain/commission";
import {
  calculerIndicateurs,
  calculerLignePnl,
  montantProratise,
  statutCompteDansStatistiques,
  type BlocageStat,
  type ReservationStat,
} from "@/domain/statistiques";
import { filtrerParPerimetre } from "@/domain/perimetre";
import { DrizzleBlocageRepository } from "@/infrastructure/db/repositories/blocage-repository";
import { DrizzleDepenseRepository } from "@/infrastructure/db/repositories/depense-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleMenagesRepository } from "@/infrastructure/db/repositories/menages-repository";
import { DrizzleRapportsRepository } from "@/infrastructure/db/repositories/rapports-repository";
import { celluleCsv } from "@/lib/csv";
import { jourParis } from "@/lib/date-paris";
import { periodeExportDepuisUrl } from "@/lib/server/periode-export";
import { perimetreDeSession } from "@/lib/server/perimetre";
import { tenantIdDeSession, verifierAccesApi } from "@/lib/server/session";
import { resoudreFiltreZone } from "@/lib/server/filtre-zone";
import type { RequestHandler } from "./$types";

function euros(centimes: number | null): string {
  return centimes === null
    ? ""
    : (centimes / 100).toFixed(2).replace(".", ",");
}

export const GET: RequestHandler = async ({ locals, url }) => {
  const session = locals.session;
  const refus = verifierAccesApi(session, ["admin", "hote", "comptable"]);
  if (refus) return refus;

  const periode = periodeExportDepuisUrl(url);
  const tenantId = tenantIdDeSession(session!);
  const { zoneId } = await resoudreFiltreZone(url, tenantId);
  const perimetre = await perimetreDeSession(session!, tenantId);

  const [logementsBruts, reservationsBrutes, mandatsBruts, blocagesBruts] =
    await Promise.all([
      new DrizzleLogementRepository().listerParTenant(tenantId, zoneId),
      new DrizzleRapportsRepository().listerReservationsPeriode(
        tenantId,
        periode.debut,
        periode.finExclue,
        zoneId,
      ),
      new DrizzleRapportsRepository().listerLogementsAvecMandat(
        tenantId,
        zoneId,
      ),
      new DrizzleBlocageRepository().listerParMois(
        tenantId,
        periode.debut,
        periode.finExclue,
      ),
    ]);

  const logements = filtrerParPerimetre(perimetre, logementsBruts).filter(
    (logement) => logement.statut === "actif",
  );
  const idsLogements = new Set(logements.map((logement) => logement.id));
  const reservations = reservationsBrutes.filter((reservation) =>
    idsLogements.has(reservation.logementId),
  );
  const reservationIds = reservations
    .map((reservation) => reservation.id)
    .filter((id): id is string => typeof id === "string");

  const rapportsRepo = new DrizzleRapportsRepository();
  const [menagesBruts, depensesBrutes, upsells] = await Promise.all([
    new DrizzleMenagesRepository().listerParPeriode(
      tenantId,
      periode.debut,
      periode.finIncluse,
      [...idsLogements],
    ),
    new DrizzleDepenseRepository().lister(tenantId, {
      du: periode.debut,
      au: periode.finIncluse,
      limite: 1000,
    }),
    rapportsRepo.listerUpsellsParReservation
      ? rapportsRepo.listerUpsellsParReservation(tenantId, reservationIds)
      : Promise.resolve([]),
  ]);

  const mandats = filtrerParPerimetre(
    perimetre,
    mandatsBruts.map((mandat) => ({ ...mandat, id: mandat.logementId })),
  ).filter((mandat) => idsLogements.has(mandat.logementId));
  const mandatParLogement = new Map(
    mandats.map((mandat) => [mandat.logementId, mandat]),
  );
  const logementParReservation = new Map(
    reservations.map((reservation) => [
      reservation.id,
      reservation.logementId,
    ]),
  );
  const extrasParLogement = new Map<string, number>();
  for (const upsell of upsells) {
    const logementId = logementParReservation.get(upsell.reservationId);
    if (!logementId) continue;
    extrasParLogement.set(
      logementId,
      (extrasParLogement.get(logementId) ?? 0) + upsell.montantCentimes,
    );
  }
  const menagesParLogement = new Map<string, number>();
  for (const menage of menagesBruts) {
    if (menage.coutCentimes === null) continue;
    menagesParLogement.set(
      menage.logementId,
      (menagesParLogement.get(menage.logementId) ?? 0) +
        menage.coutCentimes,
    );
  }
  const depensesParLogement = new Map<string, number>();
  for (const depense of depensesBrutes) {
    if (!depense.logementId) continue;
    depensesParLogement.set(
      depense.logementId,
      (depensesParLogement.get(depense.logementId) ?? 0) +
        depense.montantCentimes,
    );
  }

  const blocagesParLogement = new Map<string, BlocageStat[]>();
  for (const blocage of blocagesBruts) {
    if (!idsLogements.has(blocage.logementId)) continue;
    const liste = blocagesParLogement.get(blocage.logementId) ?? [];
    liste.push({
      logementId: blocage.logementId,
      debut: blocage.debut,
      fin: blocage.fin,
    });
    blocagesParLogement.set(blocage.logementId, liste);
  }
  const reservationsStats: ReservationStat[] = reservations.map(
    (reservation) => ({
      id: reservation.id,
      logementId: reservation.logementId,
      debut: reservation.debut,
      fin: reservation.fin,
      statut: reservation.statut,
      montantCentimes: reservation.montantCentimes,
      commissionCanalCentimes: reservation.commissionCanalCentimes,
      fraisCanalCentimes: reservation.fraisCanalCentimes,
      source: reservation.source,
      createdAtJour: reservation.createdAt
        ? jourParis(reservation.createdAt)
        : null,
    }),
  );

  const duree = nuitsEntre(periode.debut, periode.finExclue);
  const nombreMois = Math.max(1, Math.round(duree / 30));

  const lignes = [
    [
      "logement",
      "nuits_vendues",
      "nuits_disponibles",
      "occupation_pct",
      "adr_eur",
      "revpar_eur",
      "ca_hebergement_eur",
      "extras_eur",
      "ca_total_eur",
      "commission_eur",
      "commission_canal_eur",
      "frais_canal_eur",
      "charges_eur",
      "menage_eur",
      "depenses_eur",
      "net_eur",
      "cout_par_nuit_eur",
    ],
    ...logements.map((logement) => {
      const mandat = mandatParLogement.get(logement.id);
      const resasLogement = reservationsStats.filter(
        (reservation) => reservation.logementId === logement.id,
      );
      const ind = calculerIndicateurs({
        periode: { debut: periode.debut, fin: periode.finExclue },
        logementsActifs: 1,
        reservations: resasLogement,
        blocages: blocagesParLogement.get(logement.id) ?? [],
      });
      const commission = mandat
        ? montantCommission(ind.caCentimes, mandat.commissionBp)
        : 0;
      const charges = mandat
        ? mandat.chargesMensuellesCentimes * nombreMois
        : 0;
      const extras = extrasParLogement.get(logement.id) ?? 0;
      const menage = menagesParLogement.get(logement.id) ?? 0;
      const depenses = depensesParLogement.get(logement.id) ?? 0;
      const resasComptees = resasLogement.filter((reservation) =>
        statutCompteDansStatistiques(reservation.statut),
      );
      const commissionCanal = resasComptees.reduce(
        (total, reservation) =>
          total +
          montantProratise(
            reservation.commissionCanalCentimes ?? 0,
            reservation.debut,
            reservation.fin,
            periode.debut,
            periode.finExclue,
          ),
        0,
      );
      const fraisCanal = resasComptees.reduce(
        (total, reservation) =>
          total +
          montantProratise(
            reservation.fraisCanalCentimes ?? 0,
            reservation.debut,
            reservation.fin,
            periode.debut,
            periode.finExclue,
          ),
        0,
      );
      const pnl = calculerLignePnl({
        caHebergementCentimes: ind.caCentimes,
        extrasCentimes: extras,
        commissionCentimes: commission,
        commissionCanalCentimes: commissionCanal,
        fraisCanalCentimes: fraisCanal,
        chargesCentimes: charges,
        coutMenageCentimes: menage,
        depensesCentimes: depenses,
        nuitsVendues: ind.nuitsVendues,
      });
      return [
        logement.nom,
        String(ind.nuitsVendues),
        String(ind.nuitsDisponibles),
        ind.tauxOccupation === null
          ? ""
          : (ind.tauxOccupation * 100).toFixed(1).replace(".", ","),
        euros(ind.adrCentimes),
        euros(ind.revparCentimes),
        euros(ind.caCentimes),
        euros(extras),
        euros(pnl.caTotalCentimes),
        euros(commission),
        euros(commissionCanal),
        euros(fraisCanal),
        euros(charges),
        euros(menage),
        euros(depenses),
        euros(pnl.netCentimes),
        euros(pnl.coutParNuitCentimes),
      ];
    }),
  ];

  const csv = `﻿${lignes
    .map((ligne) => ligne.map(celluleCsv).join(";"))
    .join("\r\n")}`;
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="statistiques-logements-${periode.libelle}.csv"`,
      "cache-control": "private, no-store",
    },
  });
};
