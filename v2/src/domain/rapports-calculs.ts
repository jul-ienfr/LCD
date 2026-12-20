/**
 * Calculs purs de l'écran rapports (spec 011, T030).
 *
 * Le `load` historique de `routes/hote/rapports/+page.server.ts` (complexité
 * 288, 2 352 lignes) assemblait chargement SQL et ~40 blocs de calcul. Ce
 * module accueille ces blocs, sans aucune dépendance DB/SvelteKit : la route
 * charge les lignes brutes bornées au périmètre, puis appelle ces fonctions
 * (chacune ≤ 25 de complexité). Les formules sont inchangées, copiées bloc
 * par bloc derrière les tests existants.
 */

import { ajouterJours, nuitsEntre } from "./calendrier";
import { montantCommission } from "./commission";
import { calculerLignePnl, seuilRentabilite } from "./statistiques";
import type { ReservationStat, BlocageStat } from "./statistiques";
import { statutCompteDansStatistiques } from "./statistiques";
import { montantProratise } from "./statistiques";
import { calculerIndicateurs } from "./statistiques";
import { decalerPeriode } from "./statistiques";
import type { DemandePeriode } from "./statistiques";
import { calculerMixCanal } from "./releve-proprietaire";
import { joursGap } from "./gap-nights";
import { resumerFidelisation } from "./fidelisation";
import { motifsRefusFrequents } from "./demande-sejour";
import { resumerDelaisSejours } from "./statistiques";
import { panierMoyenParVoyageur } from "./statistiques";
import { compterParTranche } from "./statistiques";
import { occupationParJour, occupationParJourSemaine } from "./statistiques";
import { grilleMois, joursDuMois } from "./calendrier";
import { resumerMissions } from "./mission-stats";
import { analyserMenagesArrivees } from "./menage";
import { resumerAccesSerrures } from "./acces-serrure";
import { analyserEtatDesLieux } from "./etat-des-lieux";
import { statutConsommable } from "./stocks";
import { montantTaxeSejour } from "./fiscal";
import {
  LIBELLES_SOURCE_AVIS,
  moyennesParLogementSource,
} from "./avis";
import {
  resumerQualiteAnnonces,
  serieMensuelleQuestionnaires,
} from "./qualite-exploitation";
import {
  CRITERES_QUESTIONNAIRE,
  LIBELLES_CRITERE,
  moyenneGlobale,
  moyennesParCritere,
} from "./questionnaire";
import { completudeRegistre, entreesParDefaut, TRAITEMENTS_RGPD } from "./rgpd";
import type { EntreeRegistre } from "./rgpd";

// --- Types d'entrée légers (lignes DB déjà chargées) ----------------------

export interface LigneReservationBrute {
  id?: string;
  logementId: string;
  debut: string;
  fin: string;
  statut: string;
  montantCentimes: number;
  commissionCanalCentimes?: number | null;
  fraisCanalCentimes?: number | null;
  source: string;
  voyageurs?: number | null;
  createdAt?: Date | null;
}

export interface LigneBlocageBrute {
  logementId: string;
  debut: string;
  fin: string;
}

export interface LigneLogementBrute {
  id: string;
  nom: string;
  statut?: string;
  zoneId?: string | null;
}

export function versReservationStat(
  reservation: LigneReservationBrute,
  jourParisFn: (date: Date) => string,
): ReservationStat {
  return {
    id: reservation.id,
    logementId: reservation.logementId,
    debut: reservation.debut,
    voyageurs: reservation.voyageurs ?? undefined,
    fin: reservation.fin,
    statut: reservation.statut,
    montantCentimes: reservation.montantCentimes,
    commissionCanalCentimes: reservation.commissionCanalCentimes ?? undefined,
    fraisCanalCentimes: reservation.fraisCanalCentimes ?? undefined,
    source: reservation.source,
    createdAtJour: reservation.createdAt
      ? jourParisFn(reservation.createdAt)
      : null,
  };
}

export function versBlocageStat(blocage: LigneBlocageBrute): BlocageStat {
  return {
    logementId: blocage.logementId,
    debut: blocage.debut,
    fin: blocage.fin,
  };
}

/** Dérive le canal depuis la source (format historique inchangé). */
export function canalDepuisSource(source: string): string {
  if (source.startsWith("promo:")) return "promo";
  if (source.startsWith("utm:")) return "utm";
  if (source.startsWith("demande:")) return "demande";
  return source;
}

export function moyenne(
  valeurs: readonly number[],
): number | null {
  return valeurs.length > 0
    ? Math.round(
        (valeurs.reduce((total, valeur) => total + valeur, 0) /
          valeurs.length) *
          10,
      ) / 10
    : null;
}

// --- Bloc 1 : filtres de périmètre sur les lignes chargées ----------------

export interface FiltragePerimetre {
  logements: LigneLogementBrute[];
  logementsActifs: LigneLogementBrute[];
  idsLogements: Set<string>;
  reservationsSerie: LigneReservationBrute[];
  reservationsPickup: LigneReservationBrute[];
  pickup7: LigneReservationBrute[];
  pickup7Precedent: LigneReservationBrute[];
  pickup7CaCentimes: number;
  blocagesBrutsFiltres: LigneBlocageBrute[];
  blocages: BlocageStat[];
}

export function filtrerPerimetreRapports<E extends { logementId: string }>(
  lignes: readonly E[],
  ids: ReadonlySet<string>,
): E[] {
  return lignes.filter((ligne) => ids.has(ligne.logementId));
}

export function resumerPickup7(
  reservationsPickup: readonly LigneReservationBrute[],
  aujourdHui: string,
  jourParisFn: (date: Date) => string,
) {
  const debutPickup7 = ajouterJours(aujourdHui, -7);
  const debutPickupPrecedent = ajouterJours(aujourdHui, -14);
  const pickup7 = reservationsPickup.filter((reservation) => {
    const jour = jourParisFn(reservation.createdAt as Date);
    return jour >= debutPickup7 && jour <= aujourdHui;
  });
  const pickup7Precedent = reservationsPickup.filter((reservation) => {
    const jour = jourParisFn(reservation.createdAt as Date);
    return jour >= debutPickupPrecedent && jour < debutPickup7;
  });
  const pickup7CaCentimes = pickup7.reduce(
    (total, reservation) => total + reservation.montantCentimes,
    0,
  );
  return { pickup7, pickup7Precedent, pickup7CaCentimes };
}

/** Filtre les lignes par logement, en conservant celles sans logement (null). */
export function filtrerAucunOuDans<E extends { logementId: string | null }>(
  lignes: readonly E[],
  ids: ReadonlySet<string>,
): E[] {
  return lignes.filter(
    (ligne) => ligne.logementId === null || ids.has(ligne.logementId),
  );
}

// --- Bloc 2 : coûts et extras de la période -------------------------------

export interface CoutsExtras {
  extrasParLogement: Map<string, number>;
  extrasTotalCentimes: number;
  tauxAttacheExtras: number | null;
  panierExtrasCentimes: number | null;
  menagesParLogement: Map<string, number>;
  depensesParLogement: Map<string, number>;
  entretiensParLogement: Map<string, number>;
  sinistresParLogement: Map<string, number>;
}

/** Somme `montantCentimes` (ou valeur calculée) par logement, en ignorant les nulls. */
export function sommerParLogement<E extends { logementId: string }>(
  lignes: readonly E[],
  valeur: (ligne: E) => number | null,
): Map<string, number> {
  const carte = new Map<string, number>();
  for (const ligne of lignes) {
    const montant = valeur(ligne);
    if (montant === null) continue;
    carte.set(
      ligne.logementId,
      (carte.get(ligne.logementId) ?? 0) + montant,
    );
  }
  return carte;
}

export function calculerCoutsExtras(
  upsells: readonly { reservationId: string; logementId?: string; montantCentimes: number }[],
  reservationsSerie: readonly LigneReservationBrute[],
  menages: readonly { logementId: string; coutCentimes: number | null }[],
  depenses: readonly { logementId: string | null; montantCentimes: number }[],
  entretiens: readonly { logementId: string; coutCentimes: number }[],
  sinistres: readonly {
    logementId: string;
    montantEstimeCentimes: number;
    montantIndemniseCentimes: number | null;
  }[],
  periode: { debut: string; fin: string },
): CoutsExtras {
  const logementDeReservation = new Map(
    reservationsSerie.map((reservation) => [
      reservation.id,
      reservation.logementId,
    ]),
  );
  const extrasParLogement = new Map<string, number>();
  for (const upsell of upsells) {
    const logementId =
      upsell.logementId ?? logementDeReservation.get(upsell.reservationId);
    if (!logementId) continue;
    extrasParLogement.set(
      logementId,
      (extrasParLogement.get(logementId) ?? 0) + upsell.montantCentimes,
    );
  }
  const extrasTotalCentimes = upsells.reduce(
    (total, upsell) => total + upsell.montantCentimes,
    0,
  );
  const idsSejoursPeriode = new Set(
    reservationsSerie
      .filter(
        (reservation) =>
          reservation.debut >= periode.debut &&
          reservation.debut < periode.fin &&
          statutCompteDansStatistiques(reservation.statut),
      )
      .map((reservation) => reservation.id),
  );
  const reservationsAvecExtra = new Set(
    upsells.map((upsell) => upsell.reservationId),
  );
  const sejoursAvecExtra = [...reservationsAvecExtra].filter((id) =>
    idsSejoursPeriode.has(id),
  ).length;
  const tauxAttacheExtras =
    idsSejoursPeriode.size > 0
      ? sejoursAvecExtra / idsSejoursPeriode.size
      : null;
  const panierExtrasCentimes =
    sejoursAvecExtra > 0
      ? Math.round(extrasTotalCentimes / sejoursAvecExtra)
      : null;

  const menagesParLogement = sommerParLogement(menages, (m) => m.coutCentimes);
  const depensesParLogement = sommerParLogement(
    depenses.filter((d) => d.logementId !== null) as {
      logementId: string;
      montantCentimes: number;
    }[],
    (d) => d.montantCentimes,
  );
  const entretiensParLogement = sommerParLogement(entretiens, (e) => e.coutCentimes);
  const sinistresParLogement = sommerParLogement(sinistres, (s) =>
    Math.max(0, s.montantEstimeCentimes - (s.montantIndemniseCentimes ?? 0)),
  );

  return {
    extrasParLogement,
    extrasTotalCentimes,
    tauxAttacheExtras,
    panierExtrasCentimes,
    menagesParLogement,
    depensesParLogement,
    entretiensParLogement,
    sinistresParLogement,
  };
}

export function nombreMoisPourPeriode(
  type: string,
  periode: { debut: string; fin: string },
): number {
  return type === "trimestre"
    ? 3
    : type === "annee"
      ? 12
      : type === "mois"
        ? 1
        : Math.max(1, Math.round(nuitsEntre(periode.debut, periode.fin) / 30));
}

// --- Bloc 3 : encaissement, balance âgée, trésorerie, relances ----------

export interface Encaissement {
  factureTotalCentimes: number;
  encaisseCentimes: number;
  tauxRecouvrement: number | null;
  balanceAgee: { libelle: string; montantCentimes: number; nombre: number }[];
  encoursEchuCentimes: number;
  dsoJours: number | null;
}

export interface ImpayeAlerte {
  ref: string;
  montantCentimes: number;
  exigibleLe: string;
  joursRetard: number;
  clientNom: string | null;
}

export function construireImpayesAlertes(
  impayes: readonly { reservationId: string; montantCentimes: number; exigibleLe: string }[],
  reservationsToutes: readonly { id: string; ref?: string; clientNom?: string | null }[],
  dernierInclus: string,
): ImpayeAlerte[] {
  const resaParId = new Map(reservationsToutes.map((r) => [r.id, r]));
  return impayes.map((e) => {
    const resa = resaParId.get(e.reservationId);
    const joursRetard = Math.max(
      0,
      Math.round(
        (Date.parse(dernierInclus) - Date.parse(e.exigibleLe)) / 86_400_000,
      ),
    );
    return {
      ref: resa?.ref ?? e.reservationId,
      montantCentimes: e.montantCentimes,
      exigibleLe: e.exigibleLe,
      joursRetard,
      clientNom: resa?.clientNom ?? null,
    };
  });
}

export function calculerEncaissement(
  factures: readonly { montantTtcCentimes: number }[],
  paiements: readonly { montantCentimes: number }[],
  impayesAlertes: readonly ImpayeAlerte[],
  periode: { debut: string; fin: string },
): Encaissement {
  const factureTotalCentimes = factures.reduce(
    (total, facture) => total + facture.montantTtcCentimes,
    0,
  );
  const encaisseCentimes = paiements.reduce(
    (total, paiement) => total + paiement.montantCentimes,
    0,
  );
  const tauxRecouvrement =
    factureTotalCentimes > 0
      ? encaisseCentimes / factureTotalCentimes
      : null;
  const balanceAgee = [
    { libelle: "0–30", montantCentimes: 0, nombre: 0 },
    { libelle: "31–60", montantCentimes: 0, nombre: 0 },
    { libelle: "61–90", montantCentimes: 0, nombre: 0 },
    { libelle: "90+", montantCentimes: 0, nombre: 0 },
  ];
  for (const impaye of impayesAlertes) {
    const index =
      impaye.joursRetard <= 30
        ? 0
        : impaye.joursRetard <= 60
          ? 1
          : impaye.joursRetard <= 90
            ? 2
            : 3;
    balanceAgee[index]!.montantCentimes += impaye.montantCentimes;
    balanceAgee[index]!.nombre += 1;
  }
  const encoursEchuCentimes = impayesAlertes.reduce(
    (total, impaye) => total + impaye.montantCentimes,
    0,
  );
  const joursPeriode = nuitsEntre(periode.debut, periode.fin);
  const dsoJours =
    factureTotalCentimes > 0 && joursPeriode > 0
      ? Math.round(
          ((encoursEchuCentimes * joursPeriode) / factureTotalCentimes) * 10,
        ) / 10
      : null;
  return {
    factureTotalCentimes,
    encaisseCentimes,
    tauxRecouvrement,
    balanceAgee,
    encoursEchuCentimes,
    dsoJours,
  };
}

export interface TresorerieRelances {
  tranchesTresorerie: { libelle: string; montantCentimes: number; nombre: number }[];
  tresorerieTotale: number;
  facturesRelanceesSize: number;
  facturesPayeesApresRelance: number;
  tauxRecuperationRelances: number | null;
  payoutsPayesCount: number;
  delaiMoyenPaiementProprietaire: number | null;
  payoutsEnAttenteCount: number;
  envoisReussis: number;
  envoisConsultes: number;
  tauxConsultationReleves: number | null;
  dernierImport: { lignesRapprochees: number; lignesOrphelines: number; ecartBp: number } | null;
  lignesRapprochees: number;
  lignesOrphelines: number;
  tauxRapprochement: number | null;
}

export function calculerTresorerie(
  echeancesFutures: readonly { montantCentimes: number; exigibleLe: string }[],
  aujourdHui: string,
  relancesBrutes: readonly { factureId: string }[],
  paiements: readonly { factureId: string | null }[],
  payoutsBruts: readonly { statut: string; datePaiement: string | null; createdAt: Date }[],
  envoisBruts: readonly { statut: string }[],
  importsBruts: readonly { lignesRapprochees: number; lignesOrphelines: number; ecartBp: number }[],
): TresorerieRelances {
  const tranchesTresorerie = [
    { libelle: "0–30", montantCentimes: 0, nombre: 0 },
    { libelle: "31–60", montantCentimes: 0, nombre: 0 },
    { libelle: "61–90", montantCentimes: 0, nombre: 0 },
  ];
  for (const echeance of echeancesFutures) {
    const jours = Math.max(
      0,
      Math.round(
        (Date.parse(echeance.exigibleLe) - Date.parse(aujourdHui)) /
          86_400_000,
      ),
    );
    const index = jours <= 30 ? 0 : jours <= 60 ? 1 : 2;
    tranchesTresorerie[index]!.montantCentimes += echeance.montantCentimes;
    tranchesTresorerie[index]!.nombre += 1;
  }
  const tresorerieTotale = echeancesFutures.reduce(
    (total, echeance) => total + echeance.montantCentimes,
    0,
  );
  const facturesRelancees = new Set(
    relancesBrutes.map((relance) => relance.factureId),
  );
  const facturesPayeesApresRelance = [...facturesRelancees].filter(
    (factureId) =>
      paiements.some((paiement) => paiement.factureId === factureId),
  ).length;
  const tauxRecuperationRelances =
    facturesRelancees.size > 0
      ? facturesPayeesApresRelance / facturesRelancees.size
      : null;
  const payoutsPayes = payoutsBruts.filter(
    (payout) => payout.statut === "paye" && payout.datePaiement !== null,
  );
  const delaisPaiementProprietaire = payoutsPayes
    .map(
      (payout) =>
        (Date.parse(`${payout.datePaiement}T00:00:00Z`) -
          payout.createdAt.getTime()) /
        86_400_000,
    )
    .filter((jours) => jours >= 0);
  const delaiMoyenPaiementProprietaire =
    delaisPaiementProprietaire.length > 0
      ? Math.round(
          (delaisPaiementProprietaire.reduce(
            (total, jours) => total + jours,
            0,
          ) /
            delaisPaiementProprietaire.length) *
            10,
        ) / 10
      : null;
  const payoutsEnAttente = payoutsBruts.filter(
    (payout) => payout.statut === "en_attente" || payout.statut === "valide",
  );
  const envoisReussis = envoisBruts.filter(
    (envoi) => envoi.statut !== "echec",
  ).length;
  const envoisConsultes = envoisBruts.filter(
    (envoi) => envoi.statut === "consulte" || envoi.statut === "telecharge",
  ).length;
  const tauxConsultationReleves =
    envoisReussis > 0 ? envoisConsultes / envoisReussis : null;
  const dernierImport = importsBruts[0] ?? null;
  const lignesRapprochees = dernierImport?.lignesRapprochees ?? 0;
  const lignesOrphelines = dernierImport?.lignesOrphelines ?? 0;
  const tauxRapprochement =
    lignesRapprochees + lignesOrphelines > 0
      ? lignesRapprochees / (lignesRapprochees + lignesOrphelines)
      : null;
  return {
    tranchesTresorerie,
    tresorerieTotale,
    facturesRelanceesSize: facturesRelancees.size,
    facturesPayeesApresRelance,
    tauxRecuperationRelances,
    payoutsPayesCount: payoutsPayes.length,
    delaiMoyenPaiementProprietaire,
    payoutsEnAttenteCount: payoutsEnAttente.length,
    envoisReussis,
    envoisConsultes,
    tauxConsultationReleves,
    dernierImport,
    lignesRapprochees,
    lignesOrphelines,
    tauxRapprochement,
  };
}

// --- Bloc 4 : détail par logement (P&L) -----------------------------------

export interface LigneReleveCalculee {
  logementId: string;
  logementNom: string;
  sejours: number;
  nuits: number;
  nuitsDisponibles: number;
  occupation: number | null;
  adrCentimes: number | null;
  revparCentimes: number | null;
  caCentimes: number;
  extrasCentimes: number;
  caTotalCentimes: number;
  gapNuits: number;
  gapPotentielCentimes: number;
  commissionCentimes: number;
  commissionCanalCentimes: number;
  fraisCanalCentimes: number;
  chargesCentimes: number;
  coutMenageCentimes: number;
  depensesCentimes: number;
  coutEntretienCentimes: number;
  coutSinistresCentimes: number;
  netCentimes: number;
  coutParNuitCentimes: number | null;
  seuilRentabilite: ReturnType<typeof seuilRentabilite>;
}

export function calculerLignesReleve(
  logementsActifs: readonly LigneLogementBrute[],
  mandatsParLogement: ReadonlyMap<string, { commissionBp: number; chargesMensuellesCentimes: number }>,
  reservationsStats: readonly ReservationStat[],
  blocages: readonly BlocageStat[],
  extrasParLogement: ReadonlyMap<string, number>,
  menagesParLogement: ReadonlyMap<string, number>,
  depensesParLogement: ReadonlyMap<string, number>,
  entretiensParLogement: ReadonlyMap<string, number>,
  sinistresParLogement: ReadonlyMap<string, number>,
  nombreMoisPeriode: number,
  periode: { debut: string; fin: string },
): LigneReleveCalculee[] {
  const reservationsParLogement = new Map<string, ReservationStat[]>();
  for (const reservation of reservationsStats) {
    const liste = reservationsParLogement.get(reservation.logementId) ?? [];
    liste.push(reservation);
    reservationsParLogement.set(reservation.logementId, liste);
  }
  const blocagesParLogement = new Map<string, BlocageStat[]>();
  for (const blocage of blocages) {
    const liste = blocagesParLogement.get(blocage.logementId) ?? [];
    liste.push(blocage);
    blocagesParLogement.set(blocage.logementId, liste);
  }

  return logementsActifs.map((logement) => {
    const mandat = mandatsParLogement.get(logement.id);
    const resasLogement = reservationsParLogement.get(logement.id) ?? [];
    const blocagesLogement = blocagesParLogement.get(logement.id) ?? [];
    const ind = calculerIndicateurs({
      periode,
      logementsActifs: 1,
      reservations: resasLogement,
      blocages: blocagesLogement,
    });
    const commission = mandat
      ? montantCommission(ind.caCentimes, mandat.commissionBp)
      : 0;
    const charges = mandat
      ? mandat.chargesMensuellesCentimes * nombreMoisPeriode
      : 0;
    const extrasCentimes = extrasParLogement.get(logement.id) ?? 0;
    const coutMenageCentimes = menagesParLogement.get(logement.id) ?? 0;
    const depensesCentimes = depensesParLogement.get(logement.id) ?? 0;
    const coutEntretienCentimes =
      entretiensParLogement.get(logement.id) ?? 0;
    const coutSinistresCentimes =
      sinistresParLogement.get(logement.id) ?? 0;
    const resasComptees = resasLogement.filter((reservation) =>
      statutCompteDansStatistiques(reservation.statut),
    );
    const gapNuits = [
      ...joursGap({
        debut: periode.debut,
        fin: periode.fin,
        occupations: [
          ...resasComptees.map((reservation) => ({
            debut: reservation.debut,
            fin: reservation.fin,
          })),
          ...blocagesLogement.map((blocage) => ({
            debut: blocage.debut,
            fin: blocage.fin,
          })),
        ],
        nuitsMax: 2,
      }),
    ].length;
    const gapPotentielCentimes =
      ind.adrCentimes === null ? 0 : gapNuits * ind.adrCentimes;
    const commissionCanalCentimes = resasComptees.reduce(
      (total, reservation) =>
        total +
        montantProratise(
          reservation.commissionCanalCentimes ?? 0,
          reservation.debut,
          reservation.fin,
          periode.debut,
          periode.fin,
        ),
      0,
    );
    const fraisCanalCentimes = resasComptees.reduce(
      (total, reservation) =>
        total +
        montantProratise(
          reservation.fraisCanalCentimes ?? 0,
          reservation.debut,
          reservation.fin,
          periode.debut,
          periode.fin,
        ),
      0,
    );
    const pnl = calculerLignePnl({
      caHebergementCentimes: ind.caCentimes,
      extrasCentimes,
      commissionCentimes: commission,
      commissionCanalCentimes,
      fraisCanalCentimes,
      chargesCentimes: charges,
      coutMenageCentimes,
      depensesCentimes,
      coutEntretienCentimes,
      coutSinistresCentimes,
      nuitsVendues: ind.nuitsVendues,
    });
    return {
      logementId: logement.id,
      logementNom: logement.nom,
      sejours: ind.sejours,
      nuits: ind.nuitsVendues,
      nuitsDisponibles: ind.nuitsDisponibles,
      occupation: ind.tauxOccupation,
      adrCentimes: ind.adrCentimes,
      revparCentimes: ind.revparCentimes,
      caCentimes: ind.caCentimes,
      extrasCentimes,
      caTotalCentimes: pnl.caTotalCentimes,
      gapNuits,
      gapPotentielCentimes,
      commissionCentimes: commission,
      commissionCanalCentimes,
      fraisCanalCentimes,
      chargesCentimes: charges,
      coutMenageCentimes,
      depensesCentimes,
      coutEntretienCentimes,
      coutSinistresCentimes,
      netCentimes: pnl.netCentimes,
      coutParNuitCentimes: pnl.coutParNuitCentimes,
      seuilRentabilite: seuilRentabilite({
        chargesFixesCentimes: charges,
        caParNuitCentimes: ind.adrCentimes,
        coutVariableParNuitCentimes: pnl.coutParNuitCentimes,
        nuitsDisponibles: ind.nuitsDisponibles,
      }),
    };
  });
}

export interface TotauxReleve {
  totalCaCentimes: number;
  gapNuitsTotal: number;
  gapPotentielTotal: number;
  classement: (LigneReleveCalculee & { rang: number; partCa: number | null })[];
}

export function calculerTotauxEtClassement(
  lignesReleve: readonly LigneReleveCalculee[],
): TotauxReleve {
  const totalCaCentimes = lignesReleve.reduce(
    (total, ligne) => total + ligne.caTotalCentimes,
    0,
  );
  const gapNuitsTotal = lignesReleve.reduce(
    (total, ligne) => total + ligne.gapNuits,
    0,
  );
  const gapPotentielTotal = lignesReleve.reduce(
    (total, ligne) => total + ligne.gapPotentielCentimes,
    0,
  );
  const classement = [...lignesReleve]
    .sort((a, b) => b.caTotalCentimes - a.caTotalCentimes)
    .map((ligne, index) => ({
      ...ligne,
      rang: index + 1,
      partCa:
        totalCaCentimes > 0
          ? ligne.caTotalCentimes / totalCaCentimes
          : null,
    }));
  return { totalCaCentimes, gapNuitsTotal, gapPotentielTotal, classement };
}

export interface ZoneAgregat {
  zoneId: string;
  nom: string;
  logements: number;
  sejours: number;
  nuits: number;
  nuitsDisponibles: number;
  caCentimes: number;
  extrasCentimes: number;
  caTotalCentimes: number;
  coutMenageCentimes: number;
  depensesCentimes: number;
  netCentimes: number;
  occupation: number | null;
  partCa: number | null;
}

export function calculerParZone(
  lignesReleve: readonly LigneReleveCalculee[],
  logementsActifs: readonly LigneLogementBrute[],
  zones: readonly { id: string; nom: string }[],
  totalCaCentimes: number,
  nomZoneFourni?: ReadonlyMap<string, string>,
): ZoneAgregat[] {
  const zoneParLogement = new Map(
    logementsActifs.map((logement) => [
      logement.id,
      logement.zoneId ?? "",
    ]),
  );
  const nomZone =
    nomZoneFourni ?? new Map(zones.map((zone) => [zone.id, zone.nom]));
  const zonesAcc = new Map<string, Omit<ZoneAgregat, "occupation" | "partCa">>();
  for (const ligne of lignesReleve) {
    const zoneId = zoneParLogement.get(ligne.logementId) ?? "";
    const acc = zonesAcc.get(zoneId) ?? {
      zoneId,
      nom: zoneId ? nomZone.get(zoneId) ?? zoneId : "",
      logements: 0,
      sejours: 0,
      nuits: 0,
      nuitsDisponibles: 0,
      caCentimes: 0,
      extrasCentimes: 0,
      caTotalCentimes: 0,
      coutMenageCentimes: 0,
      depensesCentimes: 0,
      netCentimes: 0,
    };
    acc.logements += 1;
    acc.sejours += ligne.sejours;
    acc.nuits += ligne.nuits;
    acc.nuitsDisponibles += ligne.nuitsDisponibles;
    acc.caCentimes += ligne.caCentimes;
    acc.extrasCentimes += ligne.extrasCentimes;
    acc.caTotalCentimes += ligne.caTotalCentimes;
    acc.coutMenageCentimes += ligne.coutMenageCentimes;
    acc.depensesCentimes += ligne.depensesCentimes;
    acc.netCentimes += ligne.netCentimes;
    zonesAcc.set(zoneId, acc);
  }
  return [...zonesAcc.values()]
    .map((zone) => ({
      ...zone,
      occupation:
        zone.nuitsDisponibles > 0
          ? zone.nuits / zone.nuitsDisponibles
          : null,
      partCa:
        totalCaCentimes > 0
          ? zone.caTotalCentimes / totalCaCentimes
          : null,
    }))
    .sort((a, b) => b.caTotalCentimes - a.caTotalCentimes);
}

// --- Bloc 5 : calendrier d'occupation -------------------------------------

export interface CalendrierOccupation {
  moisCalendrier: string;
  semainesCalendrier: ReturnType<typeof construireSemainesCalendrier>;
}

export function construireSemainesCalendrier(
  semaines: (string | null)[][],
  occupationParDate: ReadonlyMap<
    string,
    { tauxOccupation: number | null; nuitsVendues: number; nuitsDisponibles: number }
  >,
) {
  return semaines.map((semaine) =>
    semaine.map((date) => {
      if (!date) return null;
      const jour = Number(date.slice(-2));
      const occupation = occupationParDate.get(date);
      return {
        date,
        jour,
        dansPeriode: Boolean(occupation),
        tauxOccupation: occupation?.tauxOccupation ?? null,
        nuitsVendues: occupation?.nuitsVendues ?? 0,
        nuitsDisponibles: occupation?.nuitsDisponibles ?? 0,
      };
    }),
  );
}

export function calculerCalendrierOccupation(
  dernierInclus: string,
  periode: { debut: string; fin: string },
  logementsActifsCount: number,
  reservationsStats: readonly ReservationStat[],
  blocages: readonly BlocageStat[],
) {
  const moisCalendrier = dernierInclus.slice(0, 7);
  const joursCalendrier = joursDuMois(moisCalendrier);
  const premierCalendrier = joursCalendrier[0]!;
  const dernierCalendrier = joursCalendrier[joursCalendrier.length - 1]!;
  const debutCalendrier =
    periode.debut > premierCalendrier ? periode.debut : premierCalendrier;
  const finMoisCalendrier = ajouterJours(dernierCalendrier, 1);
  const finCalendrier =
    periode.fin < finMoisCalendrier ? periode.fin : finMoisCalendrier;
  const occupationJours = occupationParJour({
    debut: debutCalendrier,
    fin: finCalendrier,
    logementsActifs: logementsActifsCount,
    reservations: reservationsStats,
    blocages,
  });
  const occupationJoursPeriode = occupationParJour({
    debut: periode.debut,
    fin: periode.fin,
    logementsActifs: logementsActifsCount,
    reservations: reservationsStats,
    blocages,
  });
  const occupationSemaine = occupationParJourSemaine(occupationJoursPeriode);
  const occupationParDate = new Map(
    occupationJours.map((jour) => [jour.date, jour]),
  );
  const semainesCalendrier = construireSemainesCalendrier(
    grilleMois(moisCalendrier),
    occupationParDate,
  );
  return { moisCalendrier, semainesCalendrier, occupationSemaine };
}

// --- Bloc 6 : demande, conversion, promotions -------------------------------

export interface BlocDemande {
  repartitionDuree: ReturnType<typeof compterParTranche>;
  repartitionLeadTime: ReturnType<typeof compterParTranche>;
  parCanal: {
    canal: string;
    sejours: number;
    annulations: number;
    caCentimes: number;
    tauxAnnulation: number | null;
  }[];
  clientsTotal: number;
  clientsRecurrents: number;
  fidelisation: ReturnType<typeof resumerFidelisation>;
  paniersCreesCount: number;
  paniersOuverts: LigneReservationBrute[];
  paniersPayesCount: number;
  tauxRecuperationPaniers: number | null;
  paniersOuvertsCentimes: number;
  repartitionGroupe: ReturnType<typeof compterParTranche>;
  recosPeriodeCount: number;
  recosAppliquees: number;
  tauxAcceptationRecos: number | null;
  visiteurs: number;
  sessions: number;
  conversions: number;
  tauxConversion: number | null;
  demandesPeriodeCount: number;
  demandesConverties: number;
  demandesRefusees: number;
  tauxConversionDemandes: number | null;
  motifsRefus: ReturnType<typeof motifsRefusFrequents>;
  delaisSejours: ReturnType<typeof resumerDelaisSejours>;
  promotions: {
    code: string;
    reservations: number;
    caCentimes: number;
    partCa: number | null;
  }[];
}

export function calculerBlocDemande(
  reservationsStats: readonly ReservationStat[],
  reservationsPeriode: readonly LigneReservationBrute[],
  reservationsSerie: readonly LigneReservationBrute[],
  indicateursCaCentimes: number,
  paniersBruts: readonly LigneReservationBrute[],
  recosBrutes: readonly { logementId: string; statut: string }[],
  demandesBrutes: readonly {
    createdAt: Date;
    logementId: string | null;
    statut: string;
  }[],
  entonnoirSuivi: { visiteurs: number; sessions: number; parType: Record<string, number> },
  idsLogements: ReadonlySet<string>,
  periode: { debut: string; fin: string },
): BlocDemande {
  const filtres = (reservation: ReservationStat) =>
    statutCompteDansStatistiques(reservation.statut) &&
    reservation.debut >= periode.debut &&
    reservation.debut < periode.fin;

  const dureesSejour = reservationsStats
    .filter(filtres)
    .map((reservation) => nuitsEntre(reservation.debut, reservation.fin))
    .filter((nuits) => nuits > 0);
  const repartitionDuree = compterParTranche(dureesSejour, [1, 3, 7, 14, 30]);

  const leadTimes = reservationsStats
    .filter(
      (reservation) =>
        filtres(reservation) && reservation.createdAtJour,
    )
    .map((reservation) =>
      Math.max(
        0,
        Math.round(
          (Date.parse(reservation.debut) -
            Date.parse(reservation.createdAtJour!)) /
            86_400_000,
        ),
      ),
    );
  const repartitionLeadTime = compterParTranche(
    leadTimes,
    [0, 7, 14, 30, 60, 90],
  );

  const parCanalDemande = new Map<
    string,
    { canal: string; sejours: number; annulations: number; caCentimes: number }
  >();
  for (const reservation of reservationsPeriode) {
    const canal = canalDepuisSource(reservation.source);
    const acc = parCanalDemande.get(canal) ?? {
      canal,
      sejours: 0,
      annulations: 0,
      caCentimes: 0,
    };
    if (reservation.statut === "annulee") {
      acc.annulations += 1;
    } else if (statutCompteDansStatistiques(reservation.statut)) {
      acc.sejours += 1;
      acc.caCentimes += montantProratise(
        reservation.montantCentimes,
        reservation.debut,
        reservation.fin,
        periode.debut,
        periode.fin,
      );
    }
    parCanalDemande.set(canal, acc);
  }
  const parCanal = [...parCanalDemande.values()]
    .map((canal) => ({
      ...canal,
      tauxAnnulation:
        canal.sejours + canal.annulations > 0
          ? canal.annulations / (canal.sejours + canal.annulations)
          : null,
    }))
    .sort((a, b) => b.sejours - a.sejours);

  const fidelisation = resumerFidelisation(
    reservationsSerie as unknown as Parameters<typeof resumerFidelisation>[0],
  );
  const paniersCrees = paniersBruts.filter((reservation) =>
    idsLogements.has(reservation.logementId),
  );
  const paniersOuverts = paniersCrees.filter(
    (reservation) => reservation.statut === "brouillon",
  );
  const paniersPayes = paniersCrees.filter(
    (reservation) =>
      reservation.statut !== "brouillon" &&
      reservation.statut !== "annulee",
  ).length;
  const tauxRecuperationPaniers =
    paniersCrees.length > 0 ? paniersPayes / paniersCrees.length : null;
  const paniersOuvertsCentimes = paniersOuverts.reduce(
    (total, reservation) => total + reservation.montantCentimes,
    0,
  );

  const taillesGroupe = reservationsStats
    .filter(filtres)
    .map((reservation) => Math.max(1, reservation.voyageurs ?? 1));
  const repartitionGroupe = compterParTranche(taillesGroupe, [1, 2, 3, 4, 5]);

  const recosPeriode = recosBrutes.filter((reco) =>
    idsLogements.has(reco.logementId),
  );
  const recosAppliquees = recosPeriode.filter(
    (reco) => reco.statut === "appliquee",
  ).length;
  const tauxAcceptationRecos =
    recosPeriode.length > 0 ? recosAppliquees / recosPeriode.length : null;

  const visiteurs = entonnoirSuivi.visiteurs;
  const sessions = entonnoirSuivi.sessions;
  const conversions = entonnoirSuivi.parType.conversion ?? 0;
  const tauxConversion = sessions > 0 ? conversions / sessions : null;

  const debutDate = new Date(`${periode.debut}T00:00:00.000Z`);
  const finDate = new Date(`${periode.fin}T00:00:00.000Z`);
  const demandesPeriode = demandesBrutes.filter(
    (demande) =>
      demande.createdAt >= debutDate &&
      demande.createdAt < finDate &&
      (demande.logementId === null ||
        idsLogements.has(demande.logementId)),
  );
  const demandesConverties = demandesPeriode.filter(
    (demande) => demande.statut === "convertie",
  ).length;
  const demandesRefusees = demandesPeriode.filter(
    (demande) => demande.statut === "refusee",
  ).length;
  const tauxConversionDemandes =
    demandesPeriode.length > 0
      ? demandesConverties / demandesPeriode.length
      : null;
  const motifsRefus = motifsRefusFrequents(
    demandesPeriode as unknown as Parameters<typeof motifsRefusFrequents>[0],
  ).slice(0, 10);
  const delaisSejours = resumerDelaisSejours(
    reservationsStats.filter(
      (reservation) =>
        reservation.debut >= periode.debut &&
        reservation.debut < periode.fin,
    ),
  );

  const promotionsAcc = new Map<
    string,
    { code: string; reservations: number; caCentimes: number }
  >();
  for (const reservation of reservationsPeriode) {
    if (
      !statutCompteDansStatistiques(reservation.statut) ||
      !reservation.source.startsWith("promo:")
    ) {
      continue;
    }
    const code = reservation.source.slice("promo:".length) || "promo";
    const acc = promotionsAcc.get(code) ?? {
      code,
      reservations: 0,
      caCentimes: 0,
    };
    acc.reservations += 1;
    acc.caCentimes += montantProratise(
      reservation.montantCentimes,
      reservation.debut,
      reservation.fin,
      periode.debut,
      periode.fin,
    );
    promotionsAcc.set(code, acc);
  }
  const promotions = [...promotionsAcc.values()]
    .map((promotion) => ({
      ...promotion,
      partCa:
        indicateursCaCentimes > 0
          ? promotion.caCentimes / indicateursCaCentimes
          : null,
    }))
    .sort((a, b) => b.caCentimes - a.caCentimes);

  return {
    repartitionDuree,
    repartitionLeadTime,
    parCanal,
    clientsTotal: fidelisation.clientsTotal,
    clientsRecurrents: fidelisation.clientsRecurrents,
    fidelisation,
    paniersCreesCount: paniersCrees.length,
    paniersOuverts,
    paniersPayesCount: paniersPayes,
    tauxRecuperationPaniers,
    paniersOuvertsCentimes,
    repartitionGroupe,
    recosPeriodeCount: recosPeriode.length,
    recosAppliquees,
    tauxAcceptationRecos,
    visiteurs,
    sessions,
    conversions,
    tauxConversion,
    demandesPeriodeCount: demandesPeriode.length,
    demandesConverties,
    demandesRefusees,
    tauxConversionDemandes,
    motifsRefus,
    delaisSejours,
    promotions,
  };
}

// --- Bloc 7 : exploitation (tickets, ménages, cautions, avis, fiches) -----

export interface BlocExploitation {
  ticketsOuverts: unknown[];
  incidentsUrgents: unknown[];
  ticketsPeriodeCount: number;
  filsCount: number;
  menagesCount: number;
  sinistresCount: number;
  entretiensCount: number;
  mttrJours: number | null;
  messagesNonLus: number;
  filsSansLecture: number;
  messagesEntrants: number;
  messagesSortants: number;
  tauxReponseMessages: number | null;
  delaiMoyenReponseMinutes: number | null;
  departsNonConfirmes: number;
  menageCoutTotal: number;
  menageScores: number[];
  menageDurees: number[];
  cautionsMontantTotal: number;
  cautionsRetenues: number;
  cautionsCapturees: number;
  avisPeriodeCount: number;
  avisNotes: number[];
  avisDistribution: { libelle: string; nombre: number }[];
  avisRepondus: number;
  avisDelais: number[];
  avisParLogementSource: ReturnType<typeof moyennesParLogementSource>;
  fichesPeriodeCount: number;
  fichesVerifiees: number;
  nationalites: { nationalite: string; nombre: number; part: number }[];
  sejoursSansFiche: number;
  tauxCouvertureFiches: number | null;
  sinistresCoutEstime: number;
  sinistresIndemnises: number;
  etatsTotal: number;
  etatsManquants: number;
  etatsDegrades: number;
  coutRemplacementCentimes: number;
  consommablesCount: number;
  stocksRuptures: number;
  stocksBas: number;
  entretienCout: number;
  objetsCount: number;
  objetsTraites: number;
  objetsFrais: number;
  taxeSejourCollectee: number;
  menagesDetail: {
    id: string;
    nom: string;
    menages: number;
    coutCentimes: number;
    scoreMoyen: number | null;
    dureeMoyenne: number | null;
  }[];
  incidentsListe: {
    id: string;
    ref: string;
    sujet: string;
    priorite: string;
    logement: string;
    creeLe: string;
  }[];
  menagesArriveesResume: ReturnType<typeof analyserMenagesArrivees>;
  accesSerrureResume: ReturnType<typeof resumerAccesSerrures>;
  missionsResume: ReturnType<typeof resumerMissions>;
}

export function calculerBlocExploitation(
  entree: {
    tickets: readonly {
      id: string;
      ref: string;
      sujet: string;
      priorite: string;
      statut: string;
      logementId: string | null;
      createdAt: Date;
      updatedAt: Date;
    }[];
    fils: readonly { id: string; logementId: string | null }[];
    resumesFils: ReadonlyMap<string, { nonLus: number }>;
    messagesBruts: readonly {
      filId: string | null;
      logementId: string | null;
      sens: string;
      createdAt: Date;
      envoyeAt: Date | null;
    }[];
    menages: readonly {
      logementId: string;
      coutCentimes: number | null;
      score: number | null;
      dureeMinutes: number | null;
    }[];
    arriveeParReservation: ReadonlyMap<string, string>;
    accesSerrure: readonly { logementId: string }[];
    missions: readonly unknown[];
    cautions: readonly { montantCentimes: number; montantRetenuCentimes: number; montantCaptureCentimes: number }[];
    avisBruts: readonly {
      logementId: string;
      note: number;
      reponse: string | null;
      repondLe: Date | null;
      createdAt: Date;
      dateExterne: string | null;
    }[];
    fichesBrutes: readonly {
      logementId: string;
      reservationId: string;
      nationalite: string;
      verificationStatut: string;
      createdAt: Date;
    }[];
    reservationsSerie: readonly LigneReservationBrute[];
    sinistres: readonly { montantEstimeCentimes: number; montantIndemniseCentimes: number | null }[];
    etatsBruts: readonly { logementId: string; date: string; lignes: Parameters<typeof analyserEtatDesLieux>[0] }[];
    consommablesBruts: readonly { logementId: string }[];
    entretiens: readonly { coutCentimes: number }[];
    objetsBruts: readonly { logementId: string; statut: string; fraisCentimes: number }[];
    factures: readonly { taxeSejourCentimes: number }[];
    logementsActifs: readonly LigneLogementBrute[];
    logementNom: ReadonlyMap<string, string>;
    idsLogements: ReadonlySet<string>;
    periode: { debut: string; fin: string };
    dernierInclus: string;
    jourParisFn: (date: Date) => string;
    maintenantIso: string;
  },
): BlocExploitation {
  const { menages } = entree;
  const { periode, dernierInclus } = entree;

  const ticketsMessages = sousBlocTicketsMessages(entree);
  const avisCautions = sousBlocAvisCautions(entree);
  const fichesStocks = sousBlocFichesStocks(entree, null);
  const {
    ticketsOuverts,
    incidentsUrgents,
    messagesNonLus,
    filsSansLecture,
    messagesEntrants,
    messagesSortants,
    tauxReponseMessages,
    delaiMoyenReponseMinutes,
  } = ticketsMessages;
  const {
    menageCoutTotal,
    menageScores,
    menageDurees,
    cautionsMontantTotal,
    cautionsRetenues,
    cautionsCapturees,
    avisNotes,
    avisDistribution,
    avisRepondus,
    avisDelais,
    avisParLogementSource,
  } = avisCautions;
  const {
    fichesVerifiees,
    nationalites,
    sejoursSansFiche,
    tauxCouvertureFiches,
    sinistresCoutEstime,
    sinistresIndemnises,
    etatsManquants,
    etatsDegrades,
    coutRemplacementCentimes,
    stocksRuptures,
    stocksBas,
    entretienCout,
    objetsTraites,
    objetsFrais,
    taxeSejourCollectee,
  } = fichesStocks;
  void ticketsOuverts; void incidentsUrgents; void messagesNonLus; void filsSansLecture;
  void messagesEntrants; void messagesSortants; void tauxReponseMessages; void delaiMoyenReponseMinutes;
  void menageCoutTotal; void menageScores; void menageDurees; void cautionsMontantTotal;
  void cautionsRetenues; void cautionsCapturees; void avisNotes; void avisDistribution;
  void avisRepondus; void avisDelais; void avisParLogementSource;
  void fichesVerifiees; void nationalites; void sejoursSansFiche; void tauxCouvertureFiches;
  void sinistresCoutEstime; void sinistresIndemnises; void etatsManquants; void etatsDegrades;
  void coutRemplacementCentimes; void stocksRuptures; void stocksBas; void entretienCout;
  void objetsTraites; void objetsFrais; void taxeSejourCollectee;

  const departsNonConfirmes = entree.reservationsSerie.filter(
    (reservation) =>
      (reservation.statut === "confirmee" ||
        reservation.statut === "en_sejour" ||
        reservation.statut === "terminee") &&
      !(reservation as { departConfirmeLe?: unknown }).departConfirmeLe &&
      reservation.fin >= periode.debut &&
      reservation.fin < periode.fin,
  ).length;

  const menagesDetail = entree.logementsActifs
    .map((logement) => {
      const items = menages.filter(
        (menage) => menage.logementId === logement.id,
      );
      const cout = items.reduce(
        (total, menage) => total + (menage.coutCentimes ?? 0),
        0,
      );
      const scores = items
        .map((menage) => menage.score)
        .filter((score): score is number => score !== null);
      const durees = items
        .map((menage) => menage.dureeMinutes)
        .filter((duree): duree is number => duree !== null);
      return {
        id: logement.id,
        nom: logement.nom,
        menages: items.length,
        coutCentimes: cout,
        scoreMoyen: moyenne(scores),
        dureeMoyenne: moyenne(durees),
      };
    })
    .filter((ligne) => ligne.menages > 0)
    .sort((a, b) => b.coutCentimes - a.coutCentimes);

  const incidentsListe = [...incidentsUrgents]
    .sort(
      (a, b) =>
        (b as { createdAt: Date }).createdAt.getTime() -
        (a as { createdAt: Date }).createdAt.getTime(),
    )
    .slice(0, 5)
    .map((ticket) => {
      const t = ticket as {
        id: string;
        ref: string;
        sujet: string;
        priorite: string;
        logementId: string | null;
        createdAt: Date;
      };
      return {
        id: t.id,
        ref: t.ref,
        sujet: t.sujet,
        priorite: t.priorite,
        logement: t.logementId
          ? entree.logementNom.get(t.logementId) ?? t.logementId
          : "",
        creeLe: entree.jourParisFn(t.createdAt),
      };
    });

  const menagesArriveesResume = analyserMenagesArrivees(
    menages as unknown as Parameters<typeof analyserMenagesArrivees>[0],
    entree.arriveeParReservation,
  );
  const accesSerrureResume = resumerAccesSerrures(
    entree.accesSerrure as unknown as Parameters<typeof resumerAccesSerrures>[0],
    entree.maintenantIso,
  );
  const missionsResume = resumerMissions(
    entree.missions as unknown as Parameters<typeof resumerMissions>[0],
  );

  return assemblerBlocExploitation(entree, {
    ...ticketsMessages,
    ...avisCautions,
    ...fichesStocks,
    departsNonConfirmes,
    menagesDetail,
    incidentsListe,
    menagesArriveesResume,
    accesSerrureResume,
    missionsResume,
  });
}

function assemblerBlocExploitation(
  _entree: unknown,
  bloc: Omit<BlocExploitation, "ticketsOuverts" | "incidentsUrgents"> & {
    ticketsOuverts: BlocExploitation["ticketsOuverts"];
    incidentsUrgents: BlocExploitation["incidentsUrgents"];
  },
): BlocExploitation {
  void _entree;
  return bloc as BlocExploitation;
}

type EntreeExploitation = Parameters<typeof calculerBlocExploitation>[0];

function sousBlocTicketsMessages(entree: EntreeExploitation) {
  const { tickets, fils, resumesFils, messagesBruts } = entree;
  const { periode, idsLogements } = entree;
  const ticketsOuverts = tickets.filter(
    (ticket) => ticket.statut === "ouvert" || ticket.statut === "en_cours",
  );
  const incidentsUrgents = ticketsOuverts.filter(
    (ticket) =>
      ticket.priorite === "urgente" || ticket.priorite === "haute",
  );
  const ticketsPeriode = tickets.filter(
    (ticket) =>
      ticket.createdAt >= new Date(`${periode.debut}T00:00:00.000Z`) &&
      ticket.createdAt < new Date(`${periode.fin}T00:00:00.000Z`),
  );
  const ticketsClos = tickets.filter(
    (ticket) =>
      (ticket.statut === "resolu" || ticket.statut === "ferme") &&
      ticket.updatedAt > ticket.createdAt,
  );
  const mttrJours =
    ticketsClos.length > 0
      ? Math.round(
          (ticketsClos.reduce(
            (total, ticket) =>
              total + (ticket.updatedAt.getTime() - ticket.createdAt.getTime()),
            0,
          ) /
            ticketsClos.length /
            86_400_000) *
            10,
        ) / 10
      : null;
  const messagesNonLus = fils.reduce(
    (total, fil) => total + (resumesFils.get(fil.id)?.nonLus ?? 0),
    0,
  );
  const filsSansLecture = fils.filter(
    (fil) => (resumesFils.get(fil.id)?.nonLus ?? 0) > 0,
  ).length;
  const messages = messagesBruts.filter(
    (message) =>
      !message.logementId || idsLogements.has(message.logementId),
  );
  const messagesParFil = new Map<string, typeof messages>();
  for (const message of messages) {
    if (!message.filId) continue;
    const liste = messagesParFil.get(message.filId) ?? [];
    liste.push(message);
    messagesParFil.set(message.filId, liste);
  }
  const delaisReponseMinutes: number[] = [];
  let filsAvecEntrant = 0;
  for (const liste of messagesParFil.values()) {
    const tries = [...liste].sort(
      (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
    );
    const entrant = tries.find((message) => message.sens === "entrant");
    if (!entrant) continue;
    filsAvecEntrant += 1;
    const reponse = tries.find(
      (message) =>
        message.sens === "sortant" &&
        (message.envoyeAt ?? message.createdAt).getTime() >=
          entrant.createdAt.getTime(),
    );
    if (reponse) {
      delaisReponseMinutes.push(
        ((reponse.envoyeAt ?? reponse.createdAt).getTime() -
          entrant.createdAt.getTime()) /
          60_000,
      );
    }
  }
  const messagesEntrants = messages.filter(
    (message) => message.sens === "entrant",
  ).length;
  const messagesSortants = messages.filter(
    (message) => message.sens === "sortant",
  ).length;
  const tauxReponseMessages =
    filsAvecEntrant > 0
      ? delaisReponseMinutes.length / filsAvecEntrant
      : null;
  const delaiMoyenReponseMinutes =
    delaisReponseMinutes.length > 0
      ? Math.round(
          delaisReponseMinutes.reduce((total, minutes) => total + minutes, 0) /
            delaisReponseMinutes.length,
        )
      : null;
  return {
    ticketsOuverts,
    incidentsUrgents,
    ticketsPeriodeCount: ticketsPeriode.length,
    filsCount: entree.fils.length,
    menagesCount: entree.menages.length,
    sinistresCount: entree.sinistres.length,
    entretiensCount: entree.entretiens.length,
    mttrJours,
    messagesNonLus,
    filsSansLecture,
    messagesEntrants,
    messagesSortants,
    tauxReponseMessages,
    delaiMoyenReponseMinutes,
  };
}

function sousBlocAvisCautions(entree: EntreeExploitation) {
  const { menages, cautions } = entree;
  const { periode, idsLogements } = entree;
  const menageCoutTotal = menages.reduce(
    (total, menage) => total + (menage.coutCentimes ?? 0),
    0,
  );
  const menageScores = menages
    .map((menage) => menage.score)
    .filter((score): score is number => score !== null);
  const menageDurees = menages
    .map((menage) => menage.dureeMinutes)
    .filter((duree): duree is number => duree !== null);
  const cautionsMontantTotal = cautions.reduce(
    (total, caution) => total + caution.montantCentimes,
    0,
  );
  const cautionsRetenues = cautions.reduce(
    (total, caution) => total + caution.montantRetenuCentimes,
    0,
  );
  const cautionsCapturees = cautions.reduce(
    (total, caution) => total + caution.montantCaptureCentimes,
    0,
  );
  const avisPeriode = entree.avisBruts.filter((avis) => {
    const date = avis.dateExterne ?? entree.jourParisFn(avis.createdAt);
    return (
      idsLogements.has(avis.logementId) &&
      date >= periode.debut &&
      date < periode.fin
    );
  });
  const avisNotes = avisPeriode.map((avis) => avis.note);
  const avisDistribution = [1, 2, 3, 4, 5].map((note) => ({
    libelle: String(note),
    nombre: avisNotes.filter((valeur) => valeur === note).length,
  }));
  const avisRepondus = avisPeriode.filter(
    (avis) => typeof avis.reponse === "string" && avis.reponse.trim() !== "",
  ).length;
  const avisDelais = avisPeriode
    .filter((avis) => avis.repondLe !== null && avis.repondLe !== undefined)
    .map(
      (avis) =>
        (avis.repondLe!.getTime() - avis.createdAt.getTime()) / 86_400_000,
    )
    .filter((jours) => jours >= 0);
  const avisParLogementSource = moyennesParLogementSource(
    avisPeriode as unknown as Parameters<typeof moyennesParLogementSource>[0],
  );
  return {
    menageCoutTotal,
    menageScores,
    menageDurees,
    cautionsMontantTotal,
    cautionsRetenues,
    cautionsCapturees,
    avisPeriodeCount: avisPeriode.length,
    avisNotes,
    avisDistribution,
    avisRepondus,
    avisDelais,
    avisParLogementSource,
  };
}

function sousBlocFichesStocks(entree: EntreeExploitation, menagesDetailDeja: unknown) {
  const { periode, dernierInclus, idsLogements } = entree;
  const debutDate = new Date(`${periode.debut}T00:00:00.000Z`);
  const finDate = new Date(`${periode.fin}T00:00:00.000Z`);
  const fichesPeriode = entree.fichesBrutes.filter(
    (fiche) =>
      idsLogements.has(fiche.logementId) &&
      fiche.createdAt >= debutDate &&
      fiche.createdAt < finDate,
  );
  const fichesVerifiees = fichesPeriode.filter(
    (fiche) => fiche.verificationStatut === "verifiee",
  ).length;
  const nationalitesAcc = new Map<string, number>();
  for (const fiche of fichesPeriode) {
    const nationalite = fiche.nationalite.trim().toUpperCase() || "—";
    nationalitesAcc.set(
      nationalite,
      (nationalitesAcc.get(nationalite) ?? 0) + 1,
    );
  }
  const nationalites = [...nationalitesAcc.entries()]
    .map(([nationalite, nombre]) => ({
      nationalite,
      nombre,
      // `nationalitesAcc` n'est alimenté que par `fichesPeriode` : toute
      // entrée implique une période non vide, le cas `0` est inatteignable.
      part: nombre / fichesPeriode.length,
    }))
    .sort((a, b) => b.nombre - a.nombre)
    .slice(0, 6);
  const reservationsAvecFiche = new Set(
    entree.fichesBrutes.map((fiche) => fiche.reservationId),
  );
  const sejoursArrivees = entree.reservationsSerie.filter(
    (reservation) =>
      statutCompteDansStatistiques(reservation.statut) &&
      reservation.debut >= periode.debut &&
      reservation.debut < periode.fin,
  );
  const sejoursSansFiche = sejoursArrivees.filter(
    (reservation) =>
      Boolean(reservation.id) &&
      !reservationsAvecFiche.has(reservation.id!),
  ).length;
  const tauxCouvertureFiches =
    sejoursArrivees.length > 0
      ? (sejoursArrivees.length - sejoursSansFiche) /
        sejoursArrivees.length
      : null;
  const sinistresCoutEstime = entree.sinistres.reduce(
    (total, sinistre) => total + sinistre.montantEstimeCentimes,
    0,
  );
  const sinistresIndemnises = entree.sinistres.reduce(
    (total, sinistre) => total + (sinistre.montantIndemniseCentimes ?? 0),
    0,
  );
  const etatsPeriode = entree.etatsBruts.filter(
    (etat) =>
      idsLogements.has(etat.logementId) &&
      etat.date >= periode.debut &&
      etat.date <= dernierInclus,
  );
  let etatsManquants = 0;
  let etatsDegrades = 0;
  let coutRemplacementCentimes = 0;
  for (const etat of etatsPeriode) {
    const analyse = analyserEtatDesLieux(etat.lignes);
    etatsManquants += analyse.manquants.length;
    etatsDegrades += analyse.degrades.length;
    coutRemplacementCentimes += analyse.coutRemplacementCentimes;
  }
  const consommables = entree.consommablesBruts.filter((consommable) =>
    idsLogements.has(consommable.logementId),
  );
  const stocksRuptures = consommables.filter(
    (consommable) => statutConsommable(consommable as never) === "rupture",
  ).length;
  const stocksBas = consommables.filter(
    (consommable) => statutConsommable(consommable as never) === "bas",
  ).length;
  const entretienCout = entree.entretiens.reduce(
    (total, entretien) => total + entretien.coutCentimes,
    0,
  );
  const objets = entree.objetsBruts.filter((objet) =>
    idsLogements.has(objet.logementId),
  );
  const objetsTraites = objets.filter(
    (objet) => objet.statut === "envoye" || objet.statut === "donne",
  ).length;
  const objetsFrais = objets.reduce(
    (total, objet) => total + objet.fraisCentimes,
    0,
  );
  const taxeSejourCollectee = entree.factures.reduce(
    (total, facture) => total + facture.taxeSejourCentimes,
    0,
  );
  void menagesDetailDeja;
  return {
    fichesPeriodeCount: fichesPeriode.length,
    fichesVerifiees,
    nationalites,
    sejoursSansFiche,
    tauxCouvertureFiches,
    sinistresCoutEstime,
    sinistresIndemnises,
    etatsTotal: etatsPeriode.length,
    etatsManquants,
    etatsDegrades,
    coutRemplacementCentimes,
    consommablesCount: consommables.length,
    stocksRuptures,
    stocksBas,
    entretienCout,
    objetsCount: objets.length,
    objetsTraites,
    objetsFrais,
    taxeSejourCollectee,
  };
}

// --- Bloc 8 : fiscalité et qualité -----------------------------------------

export function calculerTaxeSejourAttendue(
  reservationsSerie: readonly LigneReservationBrute[],
  idsLogements: ReadonlySet<string>,
  periode: { debut: string; fin: string },
  fiscal: { taxeSejourNuitPersonneCentimes: number; taxeSejourPlafondCentimes: number | null },
): number | null {
  return fiscal.taxeSejourNuitPersonneCentimes > 0
    ? reservationsSerie
        .filter(
          (reservation) =>
            idsLogements.has(reservation.logementId) &&
            statutCompteDansStatistiques(reservation.statut) &&
            reservation.debut >= periode.debut &&
            reservation.debut < periode.fin,
        )
        .reduce(
          (total, reservation) =>
            total +
            montantTaxeSejour({
              nuits: nuitsEntre(reservation.debut, reservation.fin),
              voyageurs: reservation.voyageurs ?? 1,
              taxeSejourNuitPersonneCentimes:
                fiscal.taxeSejourNuitPersonneCentimes,
              taxeSejourPlafondCentimes: fiscal.taxeSejourPlafondCentimes,
            }),
          0,
        )
    : null;
}

export interface BlocQualite {
  qualiteAnnonces: ReturnType<typeof resumerQualiteAnnonces>;
  questionnairesCount: number;
  questionnaireSerie: ReturnType<typeof serieMensuelleQuestionnaires>;
  questionnaireMoyenne: ReturnType<typeof moyenneGlobale>;
  questionnaireCriteres: ReturnType<typeof moyennesParCritere>;
  rgpdResume: ReturnType<typeof completudeRegistre>;
  auditTotal: number;
  auditRgpd: number;
  auditTop: { famille: string; nombre: number }[];
}

export function calculerBlocQualite(
  logementsActifs: readonly LigneLogementBrute[],
  annoncesConformiteBrutes: readonly { logementId: string }[],
  questionnairesBruts: readonly { logementId: string }[],
  registreRgpd: { dpoContact: string | null; hebergement: string | null; entrees: Record<string, string> } | null,
  auditFamilles: readonly { famille: string; nombre: number }[],
  dernierInclus: string,
  idsLogements: ReadonlySet<string>,
): BlocQualite {
  const conformites = annoncesConformiteBrutes.filter((conformite) =>
    idsLogements.has(conformite.logementId),
  );
  const qualiteAnnonces = resumerQualiteAnnonces(
    logementsActifs as unknown as Parameters<typeof resumerQualiteAnnonces>[0],
    conformites as unknown as Parameters<typeof resumerQualiteAnnonces>[1],
  );
  const questionnaires = questionnairesBruts.filter((questionnaire) =>
    idsLogements.has(questionnaire.logementId),
  );
  const questionnaireSerie = serieMensuelleQuestionnaires(
    questionnaires as unknown as Parameters<typeof serieMensuelleQuestionnaires>[0],
    dernierInclus.slice(0, 7),
  );
  const questionnaireMoyenne = moyenneGlobale(
    questionnaires as unknown as Parameters<typeof moyenneGlobale>[0],
  );
  const questionnaireCriteres = moyennesParCritere(
    questionnaires as unknown as Parameters<typeof moyennesParCritere>[0],
  );
  const defautsRgpd = entreesParDefaut();
  const entreesRgpd = Object.fromEntries(
    TRAITEMENTS_RGPD.map((traitement) => [
      traitement.code,
      registreRgpd?.entrees?.[traitement.code] ??
        defautsRgpd[traitement.code]!,
    ]),
  );
  const rgpdResume = completudeRegistre({
    dpoContact: registreRgpd?.dpoContact ?? null,
    hebergement: registreRgpd?.hebergement ?? "Union européenne",
    entrees: entreesRgpd as Record<string, EntreeRegistre>,
  });
  const auditTotal = auditFamilles.reduce(
    (total, famille) => total + famille.nombre,
    0,
  );
  const auditRgpd =
    auditFamilles.find((famille) => famille.famille === "rgpd")?.nombre ?? 0;
  const auditTop = auditFamilles.slice(0, 8);
  return {
    qualiteAnnonces,
    questionnairesCount: questionnaires.length,
    questionnaireSerie,
    questionnaireMoyenne,
    questionnaireCriteres,
    rgpdResume,
    auditTotal,
    auditRgpd,
    auditTop: auditTop.map((f) => ({ famille: f.famille, nombre: f.nombre })),
  };
}

export { decalerPeriode };
export { LIBELLES_SOURCE_AVIS, CRITERES_QUESTIONNAIRE, LIBELLES_CRITERE };

// --- Bloc 9 : indicateurs KPI + pickup (extrait du `load`, spec 011 T030) ---

export interface IndicateursKpi {
  indicateurs: ReturnType<typeof calculerIndicateurs>;
  indicateursPrecedents: ReturnType<typeof calculerIndicateurs>;
  indicateursADate: ReturnType<typeof calculerIndicateurs> | null;
  panierVoyageurCentimes: ReturnType<typeof panierMoyenParVoyageur>;
  trevparCentimes: number | null;
}

export function calculerIndicateursKpi(
  periode: { debut: string; fin: string },
  periodeReference: { debut: string; fin: string },
  logementsActifsCount: number,
  reservationsStats: readonly ReservationStat[],
  blocages: readonly BlocageStat[],
  reservationsSerie: readonly LigneReservationBrute[],
  extrasTotalCentimes: number,
  aujourdHui: string,
): IndicateursKpi {
  const indicateurs = calculerIndicateurs({
    periode,
    logementsActifs: logementsActifsCount,
    reservations: reservationsStats as ReservationStat[],
    blocages: blocages as BlocageStat[],
  });
  const indicateursPrecedents = calculerIndicateurs({
    periode: periodeReference,
    logementsActifs: logementsActifsCount,
    reservations: reservationsStats as ReservationStat[],
    blocages: blocages as BlocageStat[],
  });
  const periodeEnCours =
    aujourdHui >= periode.debut && aujourdHui < periode.fin;
  const indicateursADate = periodeEnCours
    ? calculerIndicateurs({
        periode: { debut: periode.debut, fin: ajouterJours(aujourdHui, 1) },
        logementsActifs: logementsActifsCount,
        reservations: reservationsStats as ReservationStat[],
        blocages: blocages as BlocageStat[],
      })
    : null;
  const panierVoyageurCentimes = panierMoyenParVoyageur(
    reservationsSerie.filter(
      (reservation) =>
        reservation.debut >= periode.debut && reservation.debut < periode.fin,
    ) as never,
  );
  const trevparCentimes =
    indicateurs.nuitsDisponibles > 0
      ? Math.round(
          (indicateurs.caCentimes + extrasTotalCentimes) /
            indicateurs.nuitsDisponibles,
        )
      : null;
  return {
    indicateurs,
    indicateursPrecedents,
    indicateursADate,
    panierVoyageurCentimes,
    trevparCentimes,
  };
}

/** Filtre pickup : séjours comptés à venir (même prédicat que l'historique). */
export function filtrerReservationsPickup(
  reservationsPickupBrutes: readonly LigneReservationBrute[],
  idsLogements: ReadonlySet<string>,
  aujourdHui: string,
): LigneReservationBrute[] {
  return reservationsPickupBrutes.filter(
    (reservation) =>
      idsLogements.has(reservation.logementId) &&
      statutCompteDansStatistiques(reservation.statut) &&
      reservation.debut >= aujourdHui,
  );
}
