/**
 * T500 — Domaine relevé propriétaire (agrégats, commission, arrondis).
 *
 * Domaine pur : aucune dépendance SvelteKit, Drizzle ou externe.
 * Réutilise `commission.ts` pour les calculs de commission.
 *
 * Un relevé propriétaire couvre une période (mois ou trimestre) et agrège
 * les données financières par logement : CA, commission, charges, net.
 */

import { montantCommission } from "./commission";
import {
  ajouterJours,
  decalerMois,
  joursDuMois,
  moisValide,
} from "./calendrier";
import { montantProratise, statutCompteDansStatistiques } from "./statistiques";
import type { Centimes } from "./pricing";

// --- Types ---

export type PeriodeReleve = "mensuel" | "trimestriel";

export interface LigneReleve {
  /** Identifiant du logement */
  logementId: string;
  /** Nom affiché du logement */
  logementNom: string;
  /** Nombre de séjours (réservations non annulées) */
  sejours: number;
  /** Chiffre d'affaires en centimes (somme des réservations non annulées) */
  caCentimes: Centimes;
  /** Commission en centimes */
  commissionCentimes: Centimes;
  /** Charges en centimes (forfait mensuel × mois + dépenses imputées) */
  chargesCentimes: Centimes;
  /** Net propriétaire en centimes (CA - commission - charges) */
  netCentimes: Centimes;
}

export interface ReleveProprietaire {
  /** Identifiant unique du relevé */
  id: string;
  /** Identifiant du tenant */
  tenantId: string;
  /** Identifiant du propriétaire (user) */
  proprietaireId: string;
  /** Nom du propriétaire */
  proprietaireNom: string;
  /** Mois de début de période (AAAA-MM) */
  moisDebut: string;
  /** Mois de fin de période (AAAA-MM) */
  moisFin: string;
  /** Type de période */
  periode: PeriodeReleve;
  /** Lignes par logement */
  lignes: readonly LigneReleve[];
  /** Totaux agrégés */
  totalCaCentimes: Centimes;
  totalCommissionCentimes: Centimes;
  totalChargesCentimes: Centimes;
  totalNetCentimes: Centimes;
  /** Date de génération */
  genereAt: string;
}

// --- Mix canal ---

export interface MixCanal {
  /** Code du canal */
  canal: string;
  /** Nombre de réservations */
  reservations: number;
  /** CA en centimes */
  caCentimes: Centimes;
  /** Commission OTA connue sur ce canal. */
  commissionCentimes: Centimes;
  /** Frais de canal connus. */
  fraisCentimes: Centimes;
  /** CA net : CA − commission − frais. */
  netCentimes: Centimes;
  /** Part du CA total (0-1) */
  partCa: number;
}

// --- Validation ---

/**
 * Valide qu'un mois est au format AAAA-MM.
 */
export function moisReleveValide(mois: string): boolean {
  return moisValide(mois);
}

/**
 * Valide qu'une période de relevé est cohérente.
 * - mensuel : moisDebut === moisFin
 * - trimestriel : moisFin = moisDebut + 2 mois
 */
export function periodeReleveValide(
  moisDebut: string,
  moisFin: string,
  periode: PeriodeReleve,
): boolean {
  if (!moisReleveValide(moisDebut) || !moisReleveValide(moisFin)) return false;
  if (periode === "mensuel") return moisDebut === moisFin;
  if (periode === "trimestriel") {
    return moisFin === decalerMois(moisDebut, 2);
  }
  return false;
}

// --- Calculs ---

/**
 * Calcule une ligne de relevé pour un logement.
 *
 * @param logementId - Identifiant du logement
 * @param logementNom - Nom affiché
 * @param reservations - Liste des réservations (montant, statut, nuits) ;
 *   annulations et brouillons sont ignorés
 * @param commissionBp - Taux de commission en points de base
 * @param chargesMensuellesCentimes - Charges forfaitaires mensuelles
 * @param depensesCentimes - Dépenses imputées au bien ou à son propriétaire
 *   sur la période (FR-048), déjà filtrées par l'appelant
 * @param moisDebut - Premier mois de la période
 * @param moisFin - Dernier mois de la période
 */
export function calculerLigneReleve(input: {
  logementId: string;
  logementNom: string;
  reservations: readonly {
    montantCentimes: number;
    statut: string;
    debut: string;
    fin: string;
  }[];
  commissionBp: number;
  chargesMensuellesCentimes: number;
  depensesCentimes?: number;
  moisDebut: string;
  moisFin: string;
}): LigneReleve {
  // Filtrer les réservations non annulées qui chevauchent la période.
  // Le CA est proratisé au nombre de nuits de la période : un séjour à cheval
  // sur deux mois ne doit pas être facturé deux fois.
  const joursDebut = joursDuMois(input.moisDebut);
  const joursFin = joursDuMois(input.moisFin);
  const premierJour = joursDebut[0]!;
  const dernierJourExclu = ajouterJours(
    joursFin[joursFin.length - 1]!,
    1,
  );

  const resasValides = input.reservations.filter(
    (r) =>
      statutCompteDansStatistiques(r.statut) &&
      r.debut < dernierJourExclu &&
      r.fin > premierJour,
  );

  const caCentimes = resasValides.reduce(
    (total, r) =>
      total +
      montantProratise(
        Math.max(0, r.montantCentimes),
        r.debut,
        r.fin,
        premierJour,
        dernierJourExclu,
      ),
    0,
  );
  const commissionCentimes = montantCommission(caCentimes, input.commissionBp);
  // Charges proportionnelles au nombre de mois dans la période, plus les
  // dépenses imputées au bien ou à son propriétaire (FR-048).
  const nombreMois = nombreMoisEntre(input.moisDebut, input.moisFin);
  const chargesCentimes =
    Math.round(input.chargesMensuellesCentimes * nombreMois) +
    Math.max(0, input.depensesCentimes ?? 0);
  const netCentimes = caCentimes - commissionCentimes - chargesCentimes;

  return {
    logementId: input.logementId,
    logementNom: input.logementNom,
    sejours: resasValides.length,
    caCentimes,
    commissionCentimes,
    chargesCentimes,
    netCentimes,
  };
}

/**
 * Construit un relevé propriétaire complet à partir des lignes.
 * Calcule les totaux automatiquement.
 */
export function construireReleve(input: {
  id: string;
  tenantId: string;
  proprietaireId: string;
  proprietaireNom: string;
  moisDebut: string;
  moisFin: string;
  periode: PeriodeReleve;
  lignes: readonly LigneReleve[];
}): ReleveProprietaire {
  if (!periodeReleveValide(input.moisDebut, input.moisFin, input.periode)) {
    throw new Error("Période de relevé invalide.");
  }

  const totalCaCentimes = input.lignes.reduce((s, l) => s + l.caCentimes, 0);
  const totalCommissionCentimes = input.lignes.reduce(
    (s, l) => s + l.commissionCentimes,
    0,
  );
  const totalChargesCentimes = input.lignes.reduce(
    (s, l) => s + l.chargesCentimes,
    0,
  );
  const totalNetCentimes = input.lignes.reduce((s, l) => s + l.netCentimes, 0);

  return {
    ...input,
    totalCaCentimes,
    totalCommissionCentimes,
    totalChargesCentimes,
    totalNetCentimes,
    genereAt: new Date().toISOString(),
  };
}

/**
 * Calcule la répartition du CA par canal.
 */
export function calculerMixCanal(
  reservations: readonly {
    canal: string;
    montantCentimes: number;
    commissionCentimes?: number;
    fraisCentimes?: number;
  }[],
): MixCanal[] {
  const parCanal = new Map<
    string,
    {
      reservations: number;
      caCentimes: number;
      commissionCentimes: number;
      fraisCentimes: number;
    }
  >();

  for (const r of reservations) {
    const existant = parCanal.get(r.canal) ?? {
      reservations: 0,
      caCentimes: 0,
      commissionCentimes: 0,
      fraisCentimes: 0,
    };
    existant.reservations += 1;
    existant.caCentimes += Math.max(0, r.montantCentimes);
    existant.commissionCentimes += Math.max(0, r.commissionCentimes ?? 0);
    existant.fraisCentimes += Math.max(0, r.fraisCentimes ?? 0);
    parCanal.set(r.canal, existant);
  }

  const caTotal = [...parCanal.values()].reduce((s, v) => s + v.caCentimes, 0);

  return [...parCanal.entries()]
    .map(([canal, donnees]) => ({
      canal,
      reservations: donnees.reservations,
      caCentimes: donnees.caCentimes,
      commissionCentimes: donnees.commissionCentimes,
      fraisCentimes: donnees.fraisCentimes,
      netCentimes:
        donnees.caCentimes -
        donnees.commissionCentimes -
        donnees.fraisCentimes,
      partCa: caTotal > 0 ? donnees.caCentimes / caTotal : 0,
    }))
    .sort((a, b) => b.caCentimes - a.caCentimes);
}

// --- Helpers internes ---

/**
 * Nombre de mois entre deux mois (inclus).
 */
function nombreMoisEntre(moisDebut: string, moisFin: string): number {
  let count = 0;
  let mois = moisDebut;
  while (mois <= moisFin) {
    count++;
    mois = decalerMois(mois, 1);
  }
  return count;
}
