/**
 * Statistiques de pilotage : périodes, prorata, occupation, séries.
 *
 * Domaine pur : aucune dépendance SvelteKit, Drizzle ou externe. Les écrans
 * fournissent des réservations et des blocages déjà bornés à leur périmètre ;
 * ce module ne fait que les compter et les répartir dans le temps.
 *
 * Règles :
 * - une nuit est l'unité de base : un séjour à cheval sur deux mois est
 *   découpé, jamais imputé en bloc au mois d'arrivée ;
 * - `fin` est toujours **exclusive**, comme partout dans LCD ;
 * - les brouillons et les annulations ne comptent ni dans l'occupation ni
 *   dans le chiffre d'affaires ;
 * - un taux sans dénominateur vaut `null`, jamais `0` : l'écran affiche `—` ;
 * - l'occupation n'est pas plafonnée : un dépassement révèle un doublon ou
 *   un blocage manquant, il doit rester visible.
 */

import {
  ajouterJours,
  dateIsoValide,
  decalerMois,
  joursDuMois,
  moisValide,
  nuitsEntre,
} from "./calendrier";

/** Intervalle `[debut, fin)`, dates AAAA-MM-JJ. */
export interface PeriodeStat {
  debut: string;
  fin: string;
}

export const TYPES_PERIODE = [
  "mois",
  "trimestre",
  "annee",
  "personnalisee",
] as const;
export type TypePeriode = (typeof TYPES_PERIODE)[number];

export function typePeriodeValide(valeur: string): valeur is TypePeriode {
  return (TYPES_PERIODE as readonly string[]).includes(valeur);
}

/** Demande de période telle qu'elle arrive d'un écran ou d'une URL. */
export interface DemandePeriode {
  type: TypePeriode;
  /** AAAA-MM pour un mois ou un trimestre ; AAAA pour une année. */
  ancre?: string;
  /** AAAA-MM-JJ inclus, pour une période personnalisée. */
  debut?: string;
  /** AAAA-MM-JJ inclus, pour une période personnalisée. */
  fin?: string;
}

function moisDepuisAncre(ancre: string | undefined): string {
  if (!ancre || !moisValide(ancre)) {
    throw new Error(`Mois d'ancrage invalide : ${ancre ?? "absent"}.`);
  }
  return ancre;
}

function anneeDepuisAncre(ancre: string | undefined): string {
  const valeur = (ancre ?? "").slice(0, 4);
  if (!/^\d{4}$/.test(valeur)) {
    throw new Error(`Année d'ancrage invalide : ${ancre ?? "absent"}.`);
  }
  return valeur;
}

/**
 * Bornes d'une période demandée. `fin` est exclusive.
 *
 * - `mois` : `ancre` = AAAA-MM ;
 * - `trimestre` : trimestre civil contenant `ancre` (AAAA-MM) ;
 * - `annee` : année civile de `ancre` (AAAA ou AAAA-MM) ;
 * - `personnalisee` : `debut` et `fin` inclus, dates valides.
 */
export function bornesPeriode(demande: DemandePeriode): PeriodeStat {
  switch (demande.type) {
    case "mois": {
      const mois = moisDepuisAncre(demande.ancre);
      const jours = joursDuMois(mois);
      return {
        debut: jours[0]!,
        fin: ajouterJours(jours[jours.length - 1]!, 1),
      };
    }
    case "trimestre": {
      const mois = moisDepuisAncre(demande.ancre);
      const annee = Number(mois.slice(0, 4));
      const numero = Number(mois.slice(5, 7));
      const premierMois = Math.floor((numero - 1) / 3) * 3 + 1;
      const debutMois = `${annee}-${String(premierMois).padStart(2, "0")}`;
      const dernierMois = decalerMois(debutMois, 2);
      const jours = joursDuMois(dernierMois);
      return {
        debut: `${debutMois}-01`,
        fin: ajouterJours(jours[jours.length - 1]!, 1),
      };
    }
    case "annee": {
      const annee = anneeDepuisAncre(demande.ancre);
      return { debut: `${annee}-01-01`, fin: `${Number(annee) + 1}-01-01` };
    }
    case "personnalisee": {
      const debut = demande.debut ?? "";
      const fin = demande.fin ?? "";
      if (
        !dateIsoValide(debut) ||
        !dateIsoValide(fin) ||
        debut > fin
      ) {
        throw new Error(
          `Période personnalisée invalide : ${debut || "absent"} → ${fin || "absent"}.`,
        );
      }
      return { debut, fin: ajouterJours(fin, 1) };
    }
    default:
      throw new Error(`Type de période inconnu : ${String(demande.type)}.`);
  }
}

/**
 * Période de comparaison, de même type :
 * mois précédent, trimestre précédent, année précédente, ou période de même
 * durée juste avant pour une période personnalisée.
 */
export function periodePrecedente(demande: DemandePeriode): PeriodeStat {
  if (demande.type === "personnalisee") {
    const bornes = bornesPeriode(demande);
    const duree = nuitsEntre(bornes.debut, bornes.fin);
    return {
      debut: ajouterJours(bornes.debut, -duree),
      fin: bornes.debut,
    };
  }
  if (demande.type === "mois") {
    return bornesPeriode({
      type: "mois",
      ancre: decalerMois(moisDepuisAncre(demande.ancre), -1),
    });
  }
  if (demande.type === "trimestre") {
    return bornesPeriode({
      type: "trimestre",
      ancre: decalerMois(moisDepuisAncre(demande.ancre), -3),
    });
  }
  const annee = anneeDepuisAncre(demande.ancre);
  return bornesPeriode({ type: "annee", ancre: String(Number(annee) - 1) });
}

/** Décale l'ancrage d'un mois, d'un trimestre ou d'une année. */
export function decalerPeriode(
  demande: DemandePeriode,
  delta: number,
): DemandePeriode {
  if (demande.type === "mois") {
    return {
      type: "mois",
      ancre: decalerMois(moisDepuisAncre(demande.ancre), delta),
    };
  }
  if (demande.type === "trimestre") {
    return {
      type: "trimestre",
      ancre: decalerMois(moisDepuisAncre(demande.ancre), delta * 3),
    };
  }
  if (demande.type === "annee") {
    return {
      type: "annee",
      ancre: String(Number(anneeDepuisAncre(demande.ancre)) + delta),
    };
  }
  return { ...demande };
}

/** Décale une date d'années civiles, en ramenant le 29 février au 28. */
function decalerDateAnnee(date: string, delta: number): string {
  const [annee, mois, jour] = date.split("-").map(Number);
  const cible = annee! + delta;
  const dernierJour = new Date(Date.UTC(cible, mois!, 0)).getUTCDate();
  const jourCible = Math.min(jour!, dernierJour);
  return `${cible}-${String(mois).padStart(2, "0")}-${String(jourCible).padStart(2, "0")}`;
}

/**
 * Même période un an plus tôt : mois, trimestre, année ou dates
 * personnalisées décalées d'une année civile.
 */
export function periodeNMoins1(demande: DemandePeriode): PeriodeStat {
  const bornes = bornesPeriode(demande);
  return {
    debut: decalerDateAnnee(bornes.debut, -1),
    fin: decalerDateAnnee(bornes.fin, -1),
  };
}

export type ModeComparaison = "precedente" | "n-1";

/** Période de référence selon le mode choisi par l'écran. */
export function periodeComparaison(
  demande: DemandePeriode,
  mode: ModeComparaison,
): PeriodeStat {
  return mode === "n-1" ? periodeNMoins1(demande) : periodePrecedente(demande);
}

/** Réservation projetée pour les agrégats. */
export interface ReservationStat {
  id?: string;
  logementId: string;
  /** Arrivée, incluse. */
  debut: string;
  /** Départ, exclusif. */
  fin: string;
  statut: string;
  montantCentimes: number;
  /** Commission OTA connue (0 ou absent = non renseignée). */
  commissionCanalCentimes?: number;
  /** Frais de canal connus (0 ou absent = non renseignés). */
  fraisCanalCentimes?: number;
  /**
   * Jour de création de la réservation (AAAA-MM-JJ, fuseau Paris), pour le
   * délai de réservation. Absent pour les imports qui ne le connaissent pas.
   */
  createdAtJour?: string | null;
  /** Source brute (`direct`, `widget`, `fournisseur:airbnb`, …). */
  source?: string;
  /** Nombre de voyageurs du séjour (panier par voyageur). */
  voyageurs?: number;
}

/** Nuit rendue indisponible (travaux, propriétaire, import OTA…). */
export interface BlocageStat {
  logementId: string;
  debut: string;
  fin: string;
}

/** Statuts qui comptent réellement dans le pilotage. */
export function statutCompteDansStatistiques(statut: string): boolean {
  return statut !== "annulee" && statut !== "brouillon";
}

/** Un statut annulé, quel que soit le reste. */
export function estAnnulee(statut: string): boolean {
  return statut === "annulee";
}

function periodeValide(periode: PeriodeStat): boolean {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(periode.debut) &&
    /^\d{4}-\d{2}-\d{2}$/.test(periode.fin) &&
    periode.debut < periode.fin
  );
}

function verifierPeriode(periode: PeriodeStat): void {
  if (!periodeValide(periode)) {
    throw new Error(
      `Période invalide : ${periode.debut} → ${periode.fin} (fin exclusive).`,
    );
  }
}

/** Nombre de nuits de `[debut, fin)` comprises dans `[borneDebut, borneFin)`. */
export function nuitsDansPeriode(
  debut: string,
  fin: string,
  borneDebut: string,
  borneFin: string,
): number {
  if (fin <= debut) return 0;
  const d = debut > borneDebut ? debut : borneDebut;
  const f = fin < borneFin ? fin : borneFin;
  if (f <= d) return 0;
  return nuitsEntre(d, f);
}

/**
 * Part du montant correspondant aux nuits de la réservation dans la période.
 * Le prorata est calculé sur les nuits, pas sur les jours : une réservation
 * de 7 nuits dont 2 tombent dans le mois compte 2/7 de son montant.
 */
export function montantProratise(
  montantCentimes: number,
  debut: string,
  fin: string,
  periodeDebut: string,
  periodeFin: string,
): number {
  const nuitsTotales = nuitsEntre(debut, fin);
  if (nuitsTotales <= 0) return 0;
  const nuitsPeriode = nuitsDansPeriode(
    debut,
    fin,
    periodeDebut,
    periodeFin,
  );
  if (nuitsPeriode <= 0) return 0;
  return Math.round((montantCentimes * nuitsPeriode) / nuitsTotales);
}

/**
 * Nuits bloquées uniques sur la période.
 *
 * Les blocages d'un même logement peuvent se chevaucher (un import OTA et un
 * blocage manuel, par exemple) : ils sont fusionnés avant d'être comptés,
 * sinon la capacité disponible serait sous-estimée deux fois.
 */
export function nuitsBloqueesUniques(
  blocages: readonly BlocageStat[],
  periodeDebut: string,
  periodeFin: string,
): number {
  const parLogement = new Map<string, { debut: string; fin: string }[]>();

  for (const blocage of blocages) {
    const debut = blocage.debut > periodeDebut ? blocage.debut : periodeDebut;
    const fin = blocage.fin < periodeFin ? blocage.fin : periodeFin;
    if (fin <= debut) continue;
    const intervalles = parLogement.get(blocage.logementId) ?? [];
    intervalles.push({ debut, fin });
    parLogement.set(blocage.logementId, intervalles);
  }

  let total = 0;
  for (const intervalles of parLogement.values()) {
    intervalles.sort((a, b) => a.debut.localeCompare(b.debut));
    let courant = intervalles[0]!;
    for (const suivant of intervalles.slice(1)) {
      if (suivant.debut <= courant.fin) {
        if (suivant.fin > courant.fin) courant = { ...courant, fin: suivant.fin };
      } else {
        total += nuitsEntre(courant.debut, courant.fin);
        courant = suivant;
      }
    }
    total += nuitsEntre(courant.debut, courant.fin);
  }
  return total;
}

/** Indicateurs d'une période. Les taux sans dénominateur valent `null`. */
export interface IndicateursPeriode {
  /** Nuits vendues dans la période, séjours à cheval découpés. */
  nuitsVendues: number;
  /** Nuits du parc actif, moins les nuits bloquées. */
  nuitsDisponibles: number;
  /** Nuits bloquées uniques retirées du disponible. */
  nuitsBloquees: number;
  /** Nuits vendues / nuits disponibles ; `null` sans capacité. */
  tauxOccupation: number | null;
  /** CA d'hébergement proratisé à la période. */
  caCentimes: number;
  /** CA moyen par nuit vendue ; `null` sans nuit. */
  adrCentimes: number | null;
  /** CA par nuit disponible ; `null` sans capacité. */
  revparCentimes: number | null;
  /** Séjours dont l'arrivée tombe dans la période (hors annulés/brouillons). */
  sejours: number;
  /** Montant complet des séjours arrivés dans la période / séjours. */
  panierMoyenCentimes: number | null;
  /** Durée moyenne des séjours arrivés dans la période. */
  dureeMoyenneNuits: number | null;
  /** Annulations dont l'arrivée tombe dans la période. */
  annulations: number;
  /** Annulations / (séjours + annulations) ; `null` sans réservation. */
  tauxAnnulation: number | null;
  /** Arrivée − création, en jours ; `null` si aucune date exploitable. */
  leadTimeMoyenJours: number | null;
}

export interface EntreeIndicateurs {
  periode: PeriodeStat;
  /** Logements actifs pris en compte (déjà filtrés par périmètre et zone). */
  logementsActifs: number;
  /** Réservations chevauchant la période, tous statuts. */
  reservations: readonly ReservationStat[];
  /** Blocages chevauchant la période, limités aux logements actifs. */
  blocages?: readonly BlocageStat[];
}

function differenceJours(arrivee: string, creation: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(creation)) return null;
  const jours = nuitsEntre(creation, arrivee);
  return jours >= 0 ? jours : null;
}

/**
 * Calcule les indicateurs d'une période à partir des données brutes.
 *
 * `sejours`, `panierMoyen`, `dureeMoyenne` et `leadTime` portent sur les
 * **arrivées** de la période ; `nuitsVendues`, `caCentimes`, `adr` et
 * `revpar` portent sur les **nuits** de la période. Les deux lectures sont
 * complémentaires et ne doivent pas être mélangées dans un même tableau.
 */
export function calculerIndicateurs(entree: EntreeIndicateurs): IndicateursPeriode {
  verifierPeriode(entree.periode);
  if (
    !Number.isInteger(entree.logementsActifs) ||
    entree.logementsActifs < 0
  ) {
    throw new Error(
      "Le nombre de logements actifs doit être un entier positif ou nul.",
    );
  }

  const { periode } = entree;
  const nuitsPeriode = nuitsEntre(periode.debut, periode.fin);
  const nuitsBloquees = nuitsBloqueesUniques(
    entree.blocages ?? [],
    periode.debut,
    periode.fin,
  );
  const nuitsDisponibles = Math.max(
    0,
    entree.logementsActifs * nuitsPeriode - nuitsBloquees,
  );

  let nuitsVendues = 0;
  let caCentimes = 0;
  let sejours = 0;
  let annulations = 0;
  let montantArriveesCentimes = 0;
  let nuitsArrivees = 0;
  let leadTimeTotal = 0;
  let leadTimeComptes = 0;

  for (const reservation of entree.reservations) {
    if (reservation.fin <= periode.debut || reservation.debut >= periode.fin) {
      continue;
    }

    if (estAnnulee(reservation.statut)) {
      if (
        reservation.debut >= periode.debut &&
        reservation.debut < periode.fin
      ) {
        annulations += 1;
      }
      continue;
    }
    if (!statutCompteDansStatistiques(reservation.statut)) continue;

    const nuits = nuitsDansPeriode(
      reservation.debut,
      reservation.fin,
      periode.debut,
      periode.fin,
    );
    nuitsVendues += nuits;
    caCentimes += montantProratise(
      reservation.montantCentimes,
      reservation.debut,
      reservation.fin,
      periode.debut,
      periode.fin,
    );

    // Les indicateurs « séjour » se lisent à la date d'arrivée : un séjour
    // commencé le mois précédent compte ses nuits, pas un séjour de plus.
    if (
      reservation.debut >= periode.debut &&
      reservation.debut < periode.fin
    ) {
      sejours += 1;
      montantArriveesCentimes += Math.max(0, reservation.montantCentimes);
      nuitsArrivees += Math.max(
        0,
        nuitsEntre(reservation.debut, reservation.fin),
      );
      const leadTime =
        reservation.createdAtJour !== null &&
        reservation.createdAtJour !== undefined
          ? differenceJours(reservation.debut, reservation.createdAtJour)
          : null;
      if (leadTime !== null) {
        leadTimeTotal += leadTime;
        leadTimeComptes += 1;
      }
    }
  }

  const reservationsArrivees = sejours + annulations;

  return {
    nuitsVendues,
    nuitsDisponibles,
    nuitsBloquees,
    tauxOccupation:
      nuitsDisponibles > 0 ? nuitsVendues / nuitsDisponibles : null,
    caCentimes,
    adrCentimes: nuitsVendues > 0 ? Math.round(caCentimes / nuitsVendues) : null,
    revparCentimes:
      nuitsDisponibles > 0
        ? Math.round(caCentimes / nuitsDisponibles)
        : null,
    sejours,
    panierMoyenCentimes:
      sejours > 0 ? Math.round(montantArriveesCentimes / sejours) : null,
    dureeMoyenneNuits:
      sejours > 0 ? Math.round((nuitsArrivees / sejours) * 10) / 10 : null,
    annulations,
    tauxAnnulation:
      reservationsArrivees > 0 ? annulations / reservationsArrivees : null,
    leadTimeMoyenJours:
      leadTimeComptes > 0
        ? Math.round((leadTimeTotal / leadTimeComptes) * 10) / 10
        : null,
  };
}

/** Variation entre une valeur et sa référence. */
export interface Variation {
  valeur: number | null;
  precedent: number | null;
  /** `valeur − precedent`, `null` si l'un des deux manque. */
  ecart: number | null;
  /** Écart relatif (0,15 = +15 %), `null` si la référence est nulle. */
  ecartPourcent: number | null;
}

export function comparerValeurs(
  valeur: number | null,
  precedent: number | null,
): Variation {
  if (valeur === null || precedent === null) {
    return { valeur, precedent, ecart: null, ecartPourcent: null };
  }
  return {
    valeur,
    precedent,
    ecart: valeur - precedent,
    ecartPourcent:
      precedent !== 0 ? (valeur - precedent) / Math.abs(precedent) : null,
  };
}

export type GranulariteSerie = "jour" | "mois";

export interface PointSerie {
  /** AAAA-MM-JJ pour `jour`, AAAA-MM pour `mois`. */
  cle: string;
  debut: string;
  fin: string;
  indicateurs: IndicateursPeriode;
}

function bornesSerie(
  periode: PeriodeStat,
  granularite: GranulariteSerie,
): PeriodeStat[] {
  const bornes: PeriodeStat[] = [];
  if (granularite === "jour") {
    let curseur = periode.debut;
    while (curseur < periode.fin) {
      const suivant = ajouterJours(curseur, 1);
      bornes.push({ debut: curseur, fin: suivant < periode.fin ? suivant : periode.fin });
      curseur = suivant;
    }
    return bornes;
  }

  let mois = periode.debut.slice(0, 7);
  const dernierMois = periode.fin.slice(0, 7);
  while (mois <= dernierMois) {
    const jours = joursDuMois(mois);
    const premier = jours[0]!;
    const dernier = jours[jours.length - 1]!;
    const debut = premier > periode.debut ? premier : periode.debut;
    const finBrute = ajouterJours(dernier, 1);
    const fin = finBrute < periode.fin ? finBrute : periode.fin;
    if (fin > debut) bornes.push({ debut, fin });
    mois = decalerMois(mois, 1);
  }
  return bornes;
}

export interface EntreeSerie {
  debut: string;
  fin: string;
  granularite: GranulariteSerie;
  logementsActifs: number;
  reservations: readonly ReservationStat[];
  blocages?: readonly BlocageStat[];
}

/**
 * Découpe une période en jours ou en mois et calcule les indicateurs de
 * chaque case. Les réservations et blocages peuvent déborder : chaque case
 * ne compte que sa part.
 */
export function serieIndicateurs(entree: EntreeSerie): PointSerie[] {
  const periode = { debut: entree.debut, fin: entree.fin };
  verifierPeriode(periode);
  return bornesSerie(periode, entree.granularite).map((borne) => ({
    cle:
      entree.granularite === "jour"
        ? borne.debut
        : borne.debut.slice(0, 7),
    debut: borne.debut,
    fin: borne.fin,
    indicateurs: calculerIndicateurs({
      periode: borne,
      logementsActifs: entree.logementsActifs,
      reservations: entree.reservations,
      blocages: entree.blocages,
    }),
  }));
}

export interface JourOccupation {
  date: string;
  nuitsVendues: number;
  nuitsDisponibles: number;
  tauxOccupation: number | null;
}

/** Occupation jour par jour, pour le calendrier de chaleur. */
export function occupationParJour(
  entree: Omit<EntreeSerie, "granularite">,
): JourOccupation[] {
  return serieIndicateurs({ ...entree, granularite: "jour" }).map((point) => ({
    date: point.cle,
    nuitsVendues: point.indicateurs.nuitsVendues,
    nuitsDisponibles: point.indicateurs.nuitsDisponibles,
    tauxOccupation: point.indicateurs.tauxOccupation,
  }));
}

export interface TrancheDistribution {
  /** Libellé affichable : `1–2`, `3–6`, `30+`. */
  libelle: string;
  nombre: number;
}

export interface OccupationJourSemaine {
  /** 0 = lundi … 6 = dimanche. */
  jour: number;
  nuitsVendues: number;
  nuitsDisponibles: number;
  tauxOccupation: number | null;
}

/** Agrège une série journalière par jour de la semaine (lundi = 0). */
export function occupationParJourSemaine(
  jours: readonly JourOccupation[],
): OccupationJourSemaine[] {
  const seaux = Array.from({ length: 7 }, (_, jour) => ({
    jour,
    nuitsVendues: 0,
    nuitsDisponibles: 0,
  }));
  for (const jour of jours) {
    const index =
      (new Date(`${jour.date}T00:00:00Z`).getUTCDay() + 6) % 7;
    const seau = seaux[index]!;
    seau.nuitsVendues += jour.nuitsVendues;
    seau.nuitsDisponibles += jour.nuitsDisponibles;
  }
  return seaux.map((seau) => ({
    ...seau,
    tauxOccupation:
      seau.nuitsDisponibles > 0
        ? seau.nuitsVendues / seau.nuitsDisponibles
        : null,
  }));
}

/**
 * Panier moyen par voyageur : CA des séjours / nombre total de voyageurs.
 * Les séjours sans nombre de voyageurs connu sont ignorés, jamais comptés
 * comme un voyageur.
 */
export function panierMoyenParVoyageur(
  reservations: readonly Pick<ReservationStat, "montantCentimes" | "voyageurs" | "statut">[],
): number | null {
  const comptees = reservations.filter(
    (
      reservation,
    ): reservation is Pick<
      ReservationStat,
      "montantCentimes" | "voyageurs" | "statut"
    > & { voyageurs: number } =>
      statutCompteDansStatistiques(reservation.statut) &&
      Number.isInteger(reservation.voyageurs) &&
      reservation.voyageurs! > 0,
  );
  const voyageurs = comptees.reduce(
    (total, reservation) => total + reservation.voyageurs,
    0,
  );
  if (voyageurs === 0) return null;
  return Math.round(
    comptees.reduce((total, reservation) => total + reservation.montantCentimes, 0) /
      voyageurs,
  );
}

/**
 * Résumé des délais de réservation et des séjours courts, sur les séjours
 * dont l'arrivée tombe dans la période (l'appelant fournit déjà ce
 * périmètre). Le last-minute compte les réservations créées moins de 7
 * jours avant l'arrivée ; les séjours courts, ceux d'au plus 2 nuits. Les
 * séjours sans date de création connue sont exclus du calcul last-minute
 * mais comptent dans les séjours courts et dans leur part.
 */
export const SEUIL_LAST_MINUTE_JOURS = 7;
export const SEUIL_SEJOUR_COURT_NUITS = 2;

export interface ResumeDelaisSejours {
  total: number;
  lastMinute: number;
  /** `null` sans séjour compté avec date de création. */
  partLastMinute: number | null;
  sejoursCourts: number;
  /** `null` sans séjour compté. */
  partSejoursCourts: number | null;
}

export function resumerDelaisSejours(
  sejours: readonly Pick<
    ReservationStat,
    "debut" | "fin" | "statut" | "createdAtJour"
  >[],
): ResumeDelaisSejours {
  let total = 0;
  let lastMinute = 0;
  let avecCreation = 0;
  let sejoursCourts = 0;

  for (const sejour of sejours) {
    if (!statutCompteDansStatistiques(sejour.statut)) continue;
    total += 1;
    if (nuitsEntre(sejour.debut, sejour.fin) <= SEUIL_SEJOUR_COURT_NUITS) {
      sejoursCourts += 1;
    }
    if (sejour.createdAtJour) {
      const delai = differenceJours(sejour.debut, sejour.createdAtJour);
      if (delai !== null) {
        avecCreation += 1;
        if (delai < SEUIL_LAST_MINUTE_JOURS) lastMinute += 1;
      }
    }
  }

  return {
    total,
    lastMinute,
    partLastMinute: avecCreation > 0 ? lastMinute / avecCreation : null,
    sejoursCourts,
    partSejoursCourts: total > 0 ? sejoursCourts / total : null,
  };
}

export interface LignePnl {
  /** CA hébergement + extras. */
  caTotalCentimes: number;
  /** CA total − commission − charges − ménage − dépenses − entretien − sinistres. */
  netCentimes: number;
  /** Coût direct (ménage + dépenses + entretien + sinistres) par nuit ; `null` sans nuit. */
  coutParNuitCentimes: number | null;
}

/** Résultat net d'un logement sur une période, tous coûts connus déduits. */
export function calculerLignePnl(input: {
  caHebergementCentimes: number;
  extrasCentimes: number;
  commissionCentimes: number;
  /** Commission OTA connue, en plus de la commission de mandat. */
  commissionCanalCentimes?: number;
  /** Frais de canal connus. */
  fraisCanalCentimes?: number;
  chargesCentimes: number;
  coutMenageCentimes: number;
  depensesCentimes: number;
  /** Entretien courant imputé au logement. */
  coutEntretienCentimes?: number;
  /** Sinistres imputés au logement (coût estimé, ou indemnisation si connue). */
  coutSinistresCentimes?: number;
  nuitsVendues: number;
}): LignePnl {
  const caTotalCentimes =
    input.caHebergementCentimes + input.extrasCentimes;
  const coutDirectCentimes =
    input.coutMenageCentimes +
    input.depensesCentimes +
    (input.coutEntretienCentimes ?? 0) +
    (input.coutSinistresCentimes ?? 0);
  return {
    caTotalCentimes,
    netCentimes:
      caTotalCentimes -
      input.commissionCentimes -
      (input.commissionCanalCentimes ?? 0) -
      (input.fraisCanalCentimes ?? 0) -
      input.chargesCentimes -
      coutDirectCentimes,
    coutParNuitCentimes:
      input.nuitsVendues > 0
        ? Math.round(coutDirectCentimes / input.nuitsVendues)
        : null,
  };
}

/**
 * Occupation minimale pour couvrir les charges fixes, à coûts variables
 * connus. `null` si le CA par nuit ne couvre pas les coûts variables : aucun
 * taux d'occupation ne rend le logement rentable.
 */
export function seuilRentabilite(input: {
  chargesFixesCentimes: number;
  caParNuitCentimes: number | null;
  coutVariableParNuitCentimes: number | null;
  nuitsDisponibles: number;
}): { nuitsNecessaires: number; tauxOccupation: number } | null {
  const margeParNuit =
    (input.caParNuitCentimes ?? 0) -
    (input.coutVariableParNuitCentimes ?? 0);
  if (margeParNuit <= 0 || input.nuitsDisponibles <= 0) return null;
  const nuitsNecessaires = Math.ceil(
    input.chargesFixesCentimes / margeParNuit,
  );
  return {
    nuitsNecessaires,
    tauxOccupation: nuitsNecessaires / input.nuitsDisponibles,
  };
}

/**
 * Taux de blocage : part des nuits du parc rendues indisponibles hors
 * réservation. Le motif est libre dans la base ; on regroupe par famille
 * connue, le reste va dans `autre`.
 */
export interface BlocageMotifStat {
  motif: string;
  nuits: number;
  nombre: number;
}

export function resumeBlocages(
  blocages: readonly {
    debut: string;
    fin: string;
    source?: string;
    motif?: string | null;
  }[],
  debut: string,
  fin: string,
  nuitsParc: number,
): {
  nuitsBloquees: number;
  tauxBlocage: number | null;
  motifs: BlocageMotifStat[];
} {
  const joursParMotif = new Map<string, Set<string>>();
  const nombresParMotif = new Map<string, number>();
  const nuitsUniques = new Set<string>();

  for (const blocage of blocages) {
    const motif =
      (blocage.motif ?? "").trim() ||
      (blocage.source === "import-ics" ? "ota" : blocage.source) ||
      "autre";
    const jours = joursParMotif.get(motif) ?? new Set<string>();
    let jour = blocage.debut > debut ? blocage.debut : debut;
    const borneFin = blocage.fin < fin ? blocage.fin : fin;
    let nuitsDuBlocage = 0;
    while (jour < borneFin) {
      jours.add(jour);
      nuitsUniques.add(jour);
      nuitsDuBlocage += 1;
      jour = new Date(Date.parse(`${jour}T00:00:00Z`) + 86_400_000)
        .toISOString()
        .slice(0, 10);
    }
    // Un blocage entièrement hors période ne crée pas de ligne à zéro nuit.
    if (nuitsDuBlocage === 0) continue;
    nombresParMotif.set(motif, (nombresParMotif.get(motif) ?? 0) + 1);
    joursParMotif.set(motif, jours);
  }

  return {
    nuitsBloquees: nuitsUniques.size,
    tauxBlocage: nuitsParc > 0 ? nuitsUniques.size / nuitsParc : null,
    motifs: [...joursParMotif]
      .map(([motif, jours]) => ({
        motif,
        nuits: jours.size,
        nombre: nombresParMotif.get(motif)!,
      }))
      .sort((a, b) => b.nuits - a.nuits || a.motif.localeCompare(b.motif)),
  };
}

/**
 * Compte des valeurs dans des tranches successives.
 * `bornes` sont les débuts de tranche, strictement croissants.
 * Les valeurs inférieures à la première borne sont ignorées.
 */
export function compterParTranche(
  valeurs: readonly number[],
  bornes: readonly number[],
): TrancheDistribution[] {
  const debut = [...bornes].sort((a, b) => a - b);
  return debut.map((min, index) => {
    const max = debut[index + 1] !== undefined ? debut[index + 1]! - 1 : null;
    return {
      libelle: max === null ? `${min}+` : `${min}–${max}`,
      nombre: valeurs.filter(
        (valeur) => valeur >= min && (max === null || valeur <= max),
      ).length,
    };
  });
}
