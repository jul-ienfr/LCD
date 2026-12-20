/**
 * Tarification par saison, canal et last-minute (spec 009, US4).
 *
 * Domaine pur : aucun import SvelteKit, Drizzle ou ErreurMetier. Tous les
 * montants sont des entiers en centimes ; les taux sont en points de base
 * (1500 = 15 %). Les dates sont des chaînes AAAA-MM-JJ, en UTC, avec une fin
 * de période exclusive.
 */

export type ModePrixCanal = "regle" | "fixe";

export interface Saison {
  id: string;
  /** null = s'applique à tous les logements du tenant. */
  logementId: string | null;
  nom: string;
  /** Début inclus, AAAA-MM-JJ. */
  debut: string;
  /** Fin exclusive, AAAA-MM-JJ. */
  fin: string;
  prixNuitCentimes: number;
  priorite: number;
}

export interface RegleLastMinute {
  id: string;
  logementId: string | null;
  /** Nombre de jours avant l'arrivée où la remise s'applique (0..60). */
  joursAvant: number;
  /** Remise en points de base, 0..9000 (1500 = 15 %). */
  remiseBp: number;
  actif: boolean;
}

export interface RegleCanal {
  /** `regle` = ajustement en points de base ; `fixe` = prix imposé. */
  mode: ModePrixCanal;
  /** bp si mode `regle` (peut être négatif), centimes si mode `fixe`. */
  valeur: number;
}

export interface RegleGapNight {
  id: string;
  logementId: string | null;
  /** Longueur maximale du trou comblé (1..14 nuits). */
  nuitsMax: number;
  remiseBp: number;
  actif: boolean;
}

export interface RegleRemiseSejour {
  id: string;
  logementId: string | null;
  /** Nombre de nuits à partir duquel la remise s'applique (2..60). */
  nuitsMin: number;
  remiseBp: number;
  actif: boolean;
}

export interface EntreePrixNuit {
  date: string;
  baseCentimes: number;
  logementId: string;
  saisons: readonly Saison[];
  regleCanal?: RegleCanal | null;
  regleLastMinute?: RegleLastMinute | null;
  /** Renseignée seulement si la nuit comble un trou entre deux séjours. */
  regleGap?: RegleGapNight | null;
  aujourdHui: string;
  /** Plancher de vente, défaut 1 centime. */
  plancherCentimes?: number;
}

export interface DetailPrixNuit {
  baseCentimes: number;
  /** Prix de la saison retenue, ou null si aucune. */
  saisonCentimes: number | null;
  /** Prix après la règle de canal. */
  canalCentimes: number;
  /** Prix après la remise last-minute. */
  lastMinuteCentimes: number;
  /** Prix après la remise gap night. */
  gapCentimes?: number;
  /** Prix final, jamais sous le plancher. */
  finalCentimes: number;
  /** Étapes appliquées, dans l'ordre, pour expliquer le prix. */
  etapes: string[];
}

const JOUR_MS = 86_400_000;

function dateValide(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const ms = Date.parse(`${date}T00:00:00.000Z`);
  if (!Number.isFinite(ms)) return false;
  return new Date(ms).toISOString().slice(0, 10) === date;
}

function ajouterJours(date: string, jours: number): string {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() + jours * JOUR_MS)
    .toISOString()
    .slice(0, 10);
}

function arrondiSup(value: number): number {
  return Math.round(value);
}

/**
 * Saison applicable à une date : période [debut, fin[, logement spécifique
 * ou global. La priorité la plus haute gagne ; à priorité égale, le logement
 * spécifique prime sur le global, puis la date de début la plus récente.
 */
export function saisonApplicable(
  saisons: readonly Saison[],
  date: string,
  logementId: string,
): Saison | null {
  const candidates = saisons.filter(
    (saison) =>
      date >= saison.debut &&
      date < saison.fin &&
      (saison.logementId === null || saison.logementId === logementId),
  );
  if (candidates.length === 0) return null;
  return (
    [...candidates].sort((a, b) => {
      if (a.priorite !== b.priorite) return b.priorite - a.priorite;
      const specificite =
        (a.logementId === logementId ? 0 : 1) -
        (b.logementId === logementId ? 0 : 1);
      if (specificite !== 0) return specificite;
      return b.debut.localeCompare(a.debut);
    })[0]!
  );
}

/** Applique la règle de prix d'un canal au prix courant. */
export function appliquerPrixCanal(
  prixCentimes: number,
  regle: RegleCanal | null | undefined,
): number {
  if (!regle) return prixCentimes;
  if (regle.mode === "fixe") {
    return Number.isInteger(regle.valeur) && regle.valeur > 0
      ? regle.valeur
      : prixCentimes;
  }
  if (!Number.isInteger(regle.valeur)) return prixCentimes;
  const bp = Math.min(50_000, Math.max(-9_000, regle.valeur));
  return Math.max(1, arrondiSup((prixCentimes * (10_000 + bp)) / 10_000));
}

/**
 * Applique la remise last-minute : uniquement pour une nuit future, dans la
 * fenêtre de la règle. Une règle inactive ou invalide ne change rien.
 */
export function appliquerLastMinute(
  prixCentimes: number,
  date: string,
  aujourdHui: string,
  regle: RegleLastMinute | null | undefined,
): number {
  if (!regle || !regle.actif) return prixCentimes;
  if (
    !Number.isInteger(regle.joursAvant) ||
    regle.joursAvant < 0 ||
    regle.joursAvant > 60 ||
    !Number.isInteger(regle.remiseBp) ||
    regle.remiseBp < 0 ||
    regle.remiseBp > 9_000
  ) {
    return prixCentimes;
  }
  if (date < aujourdHui) return prixCentimes;
  if (date > ajouterJours(aujourdHui, regle.joursAvant)) return prixCentimes;
  return Math.max(
    1,
    arrondiSup((prixCentimes * (10_000 - regle.remiseBp)) / 10_000),
  );
}

/**
 * Applique la remise long séjour à un prix de nuit quand le séjour atteint
 * le minimum de nuits. Une règle inactive ou invalide ne change rien.
 */
export function appliquerRemiseSejour(
  prixCentimes: number,
  nuits: number,
  regle: RegleRemiseSejour | null | undefined,
): number {
  if (!regle || !regle.actif) return prixCentimes;
  if (
    !Number.isInteger(regle.nuitsMin) ||
    regle.nuitsMin < 2 ||
    regle.nuitsMin > 60 ||
    !Number.isInteger(regle.remiseBp) ||
    regle.remiseBp < 0 ||
    regle.remiseBp > 9_000 ||
    !Number.isInteger(nuits) ||
    nuits < regle.nuitsMin
  ) {
    return prixCentimes;
  }
  return Math.max(
    1,
    arrondiSup((prixCentimes * (10_000 - regle.remiseBp)) / 10_000),
  );
}

/** Applique la remise d'une nuit d'écart déjà identifiée comme éligible. */
export function appliquerGapNight(
  prixCentimes: number,
  regle: RegleGapNight | null | undefined,
): number {
  if (!regle || !regle.actif) return prixCentimes;
  if (
    !Number.isInteger(regle.nuitsMax) ||
    regle.nuitsMax < 1 ||
    regle.nuitsMax > 14 ||
    !Number.isInteger(regle.remiseBp) ||
    regle.remiseBp < 0 ||
    regle.remiseBp > 9_000
  ) {
    return prixCentimes;
  }
  return Math.max(
    1,
    arrondiSup((prixCentimes * (10_000 - regle.remiseBp)) / 10_000),
  );
}

/**
 * Calcul complet d'une nuit : base → saison → canal → last-minute → gap →
 * plancher. Le détail permet d'expliquer le prix sans recalculer.
 */
export function calculerPrixNuit(entree: EntreePrixNuit): DetailPrixNuit {
  if (!dateValide(entree.date)) {
    throw new Error(`Date invalide (attendu AAAA-MM-JJ) : ${entree.date}`);
  }
  if (!dateValide(entree.aujourdHui)) {
    throw new Error(
      `Date du jour invalide (attendu AAAA-MM-JJ) : ${entree.aujourdHui}`,
    );
  }
  if (
    !Number.isInteger(entree.baseCentimes) ||
    entree.baseCentimes < 0
  ) {
    throw new Error("Le prix de base doit être un entier positif en centimes.");
  }

  const etapes: string[] = [];
  const saison = saisonApplicable(
    entree.saisons,
    entree.date,
    entree.logementId,
  );
  const saisonCentimes =
    saison && Number.isInteger(saison.prixNuitCentimes) && saison.prixNuitCentimes > 0
      ? saison.prixNuitCentimes
      : null;
  const apresSaison = saisonCentimes ?? entree.baseCentimes;
  if (saisonCentimes !== null) {
    etapes.push(`saison ${saison!.nom} ${saisonCentimes} c`);
  }

  const canalCentimes = appliquerPrixCanal(
    apresSaison,
    entree.regleCanal,
  );
  if (canalCentimes !== apresSaison) {
    etapes.push(
      entree.regleCanal?.mode === "fixe"
        ? `canal fixe ${canalCentimes} c`
        : `canal ${entree.regleCanal!.valeur} bp`,
    );
  }

  const lastMinuteCentimes = appliquerLastMinute(
    canalCentimes,
    entree.date,
    entree.aujourdHui,
    entree.regleLastMinute,
  );
  if (lastMinuteCentimes !== canalCentimes) {
    etapes.push(`last-minute -${entree.regleLastMinute!.remiseBp} bp`);
  }

  const gapCentimes = appliquerGapNight(
    lastMinuteCentimes,
    entree.regleGap,
  );
  if (gapCentimes !== lastMinuteCentimes) {
    etapes.push(`gap night -${entree.regleGap!.remiseBp} bp`);
  }

  const plancher =
    Number.isInteger(entree.plancherCentimes) &&
    entree.plancherCentimes! > 0
      ? entree.plancherCentimes!
      : 1;
  const finalCentimes = Math.max(plancher, gapCentimes);
  if (finalCentimes !== gapCentimes) {
    etapes.push(`plancher ${plancher} c`);
  }

  return {
    baseCentimes: entree.baseCentimes,
    saisonCentimes,
    canalCentimes,
    lastMinuteCentimes,
    gapCentimes,
    finalCentimes,
    etapes,
  };
}
