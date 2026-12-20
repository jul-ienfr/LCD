/**
 * Rapport statistique par logement, partagé par le PDF et l'envoi programmé.
 *
 * Même périmètre que les exports : une période `debut`/`fin` inclusive ou un
 * mois, et une liste de logements déjà filtrée par l'appelant.
 */
import { nuitsEntre } from "@/domain/calendrier";
import { montantCommission } from "@/domain/commission";
import {
  calculerIndicateurs,
  calculerLignePnl,
  montantProratise,
  type BlocageStat,
  type ReservationStat,
} from "@/domain/statistiques";
import { DrizzleBlocageRepository } from "@/infrastructure/db/repositories/blocage-repository";
import { DrizzleDepenseRepository } from "@/infrastructure/db/repositories/depense-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { DrizzleMenagesRepository } from "@/infrastructure/db/repositories/menages-repository";
import { DrizzleRapportsRepository } from "@/infrastructure/db/repositories/rapports-repository";
import type { PeriodeExport } from "@/lib/server/periode-export";

export interface LigneRapportLogement {
  logementId: string;
  logementNom: string;
  nuitsVendues: number;
  nuitsDisponibles: number;
  tauxOccupation: number | null;
  adrCentimes: number | null;
  revparCentimes: number | null;
  caHebergementCentimes: number;
  extrasCentimes: number;
  caTotalCentimes: number;
  commissionCentimes: number;
  commissionCanalCentimes: number;
  fraisCanalCentimes: number;
  chargesCentimes: number;
  coutMenageCentimes: number;
  depensesCentimes: number;
  netCentimes: number;
  coutParNuitCentimes: number | null;
}

export interface RapportStatistiques {
  periode: PeriodeExport;
  global: {
    logements: number;
    nuitsVendues: number;
    nuitsDisponibles: number;
    tauxOccupation: number | null;
    adrCentimes: number | null;
    revparCentimes: number | null;
    caTotalCentimes: number;
    netCentimes: number;
  };
  lignes: LigneRapportLogement[];
}

export async function chargerRapportStatistiques(input: {
  tenantId: string;
  periode: PeriodeExport;
  zoneId?: string;
  /** Identifiants autorisés ; absent = tout le parc du périmètre. */
  logementIds?: ReadonlySet<string>;
}): Promise<RapportStatistiques> {
  const { tenantId, periode, zoneId } = input;
  const rapportsRepo = new DrizzleRapportsRepository();

  const [logementsBruts, reservationsBrutes, mandatsBruts, blocagesBruts] =
    await Promise.all([
      new DrizzleLogementRepository().listerParTenant(tenantId, zoneId),
      rapportsRepo.listerReservationsPeriode(
        tenantId,
        periode.debut,
        periode.finExclue,
        zoneId,
      ),
      rapportsRepo.listerLogementsAvecMandat(tenantId, zoneId),
      new DrizzleBlocageRepository().listerParMois(
        tenantId,
        periode.debut,
        periode.finExclue,
      ),
    ]);

  const logements = logementsBruts.filter(
    (logement) =>
      logement.statut === "actif" &&
      (!input.logementIds || input.logementIds.has(logement.id)),
  );
  const idsLogements = new Set(logements.map((logement) => logement.id));
  const reservations = reservationsBrutes.filter((reservation) =>
    idsLogements.has(reservation.logementId),
  );
  const reservationIds = reservations
    .map((reservation) => reservation.id)
    .filter((id): id is string => typeof id === "string");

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

  const mandatParLogement = new Map(
    mandatsBruts
      .filter((mandat) => idsLogements.has(mandat.logementId))
      .map((mandat) => [mandat.logementId, mandat]),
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
      source: reservation.source,
    }),
  );

  const duree = nuitsEntre(periode.debut, periode.finExclue);
  const nombreMois = Math.max(1, Math.round(duree / 30));

  const lignes = logements.map((logement) => {
    const mandat = mandatParLogement.get(logement.id);
    const ind = calculerIndicateurs({
      periode: { debut: periode.debut, fin: periode.finExclue },
      logementsActifs: 1,
      reservations: reservationsStats.filter(
        (reservation) => reservation.logementId === logement.id,
      ),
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
    const resasComptees = reservationsStats.filter(
      (reservation) =>
        reservation.logementId === logement.id &&
        reservation.statut !== "annulee" &&
        reservation.statut !== "brouillon",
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
    return {
      logementId: logement.id,
      logementNom: logement.nom,
      nuitsVendues: ind.nuitsVendues,
      nuitsDisponibles: ind.nuitsDisponibles,
      tauxOccupation: ind.tauxOccupation,
      adrCentimes: ind.adrCentimes,
      revparCentimes: ind.revparCentimes,
      caHebergementCentimes: ind.caCentimes,
      extrasCentimes: extras,
      caTotalCentimes: pnl.caTotalCentimes,
      commissionCentimes: commission,
      commissionCanalCentimes: commissionCanal,
      fraisCanalCentimes: fraisCanal,
      chargesCentimes: charges,
      coutMenageCentimes: menage,
      depensesCentimes: depenses,
      netCentimes: pnl.netCentimes,
      coutParNuitCentimes: pnl.coutParNuitCentimes,
    };
  });

  const nuitsVendues = lignes.reduce(
    (total, ligne) => total + ligne.nuitsVendues,
    0,
  );
  const nuitsDisponibles = lignes.reduce(
    (total, ligne) => total + ligne.nuitsDisponibles,
    0,
  );
  const caTotalCentimes = lignes.reduce(
    (total, ligne) => total + ligne.caTotalCentimes,
    0,
  );
  const netCentimes = lignes.reduce(
    (total, ligne) => total + ligne.netCentimes,
    0,
  );

  return {
    periode,
    global: {
      logements: logements.length,
      nuitsVendues,
      nuitsDisponibles,
      tauxOccupation:
        nuitsDisponibles > 0 ? nuitsVendues / nuitsDisponibles : null,
      adrCentimes:
        nuitsVendues > 0
          ? Math.round(caTotalCentimes / nuitsVendues)
          : null,
      revparCentimes:
        nuitsDisponibles > 0
          ? Math.round(caTotalCentimes / nuitsDisponibles)
          : null,
      caTotalCentimes,
      netCentimes,
    },
    lignes,
  };
}
