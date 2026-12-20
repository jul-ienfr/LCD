const JOUR = 86_400_000;

export interface RelancePaiement {
  tenantId: string;
  echeanceId: string;
  reservationId: string;
  ref: string;
  clientNom: string | null;
  email: string | null;
  /** Langue du voyageur pour l'e-mail ; absent = français. */
  langue?: string;
  logementNom: string;
  debut: string;
  fin: string;
  type: string;
  montantCentimes: number;
  exigibleLe: string;
  joursRestants: number;
  enRetard: boolean;
}

export interface LigneRelance {
  echeanceId: string;
  reservationId: string;
  ref: string;
  clientNom: string | null;
  email: string | null;
  /** Langue du voyageur pour l'e-mail ; absent = français. */
  langue?: string;
  logementNom: string;
  debut: string;
  fin: string;
  type: string;
  montantCentimes: number;
  exigibleLe: string;
}

export interface ParametresRelance {
  tenantId: string;
  aujourdhui: string;
  fenetreJours?: number;
  /**
   * Jours de relance autorisés, exprimés en jours restants signés
   * (positif = avant l'échéance, négatif = après). Absent = tous les jours.
   * Évite un email quotidien pour une échéance impayée.
   */
  joursDeRelance?: readonly number[];
}

/**
 * Cadence des relances d'échéance : J-30, J-7, J-1, jour même, puis
 * J+1, J+7, J+15 et J+30 après l'impayé. Une seule relance par jour de cron.
 */
export const CADENCES_RELANCE_PAIEMENT: readonly number[] = [
  30, 7, 1, 0, -1, -7, -15, -30,
];

/**
 * Sélectionne les échéances à relancer : dues ou à échoir dans la fenêtre
 * (30 jours par défaut). Les plus anciennes d'abord.
 */
export function echeancesARelancer(
  lignes: readonly LigneRelance[],
  parametres: ParametresRelance,
): RelancePaiement[] {
  const fenetre = parametres.fenetreJours ?? 30;
  const limite = ajouterJours(parametres.aujourdhui, fenetre);
  const cadence = parametres.joursDeRelance;

  return lignes
    .filter((ligne) => ligne.exigibleLe <= limite)
    .map((ligne) => {
      const joursRestants = Math.round(
        (new Date(`${ligne.exigibleLe}T00:00:00Z`).getTime() -
          new Date(`${parametres.aujourdhui}T00:00:00Z`).getTime()) /
          JOUR,
      );
      return {
        tenantId: parametres.tenantId,
        echeanceId: ligne.echeanceId,
        reservationId: ligne.reservationId,
        ref: ligne.ref,
        clientNom: ligne.clientNom,
        email: ligne.email,
        langue: ligne.langue,
        logementNom: ligne.logementNom,
        debut: ligne.debut,
        fin: ligne.fin,
        type: ligne.type,
        montantCentimes: ligne.montantCentimes,
        exigibleLe: ligne.exigibleLe,
        joursRestants,
        enRetard: joursRestants < 0,
      };
    })
    .filter(
      (relance) => !cadence || cadence.includes(relance.joursRestants),
    )
    .sort((a, b) => a.exigibleLe.localeCompare(b.exigibleLe));
}

export function ajouterJours(date: string, jours: number): string {
  return new Date(
    new Date(`${date}T00:00:00Z`).getTime() + jours * JOUR,
  )
    .toISOString()
    .slice(0, 10);
}
