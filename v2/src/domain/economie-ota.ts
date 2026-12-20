/**
 * Calculateur public d'économie OTA (spec 009, US11 / T201).
 *
 * Compare, sur un an, la commission versée à une plateforme et l'abonnement
 * LCD PILOTAGE. Tout est en centimes entiers ; le taux est en points de base
 * (1500 = 15 %). Le calcul ne suppose aucun taux caché : la commission est
 * saisie par le visiteur, la seule hypothèse fixe est le prix PILOTAGE public.
 */
import type { Centimes } from "./pricing";

export interface EntreeEconomieOta {
  prixNuitCentimes: Centimes;
  nuitsParAn: number;
  /** Commission OTA en points de base (1500 = 15 %). */
  commissionBp: number;
  abonnementMensuelCentimes: Centimes;
}

export interface EconomieOta {
  caAnnuelCentimes: Centimes;
  commissionAnnuelleCentimes: Centimes;
  abonnementAnnuelCentimes: Centimes;
  economieAnnuelleCentimes: Centimes;
}

function borne(valeur: number, min: number, max: number): number {
  if (!Number.isFinite(valeur)) return min;
  return Math.min(max, Math.max(min, Math.round(valeur)));
}

export function calculerEconomieOta(
  entree: EntreeEconomieOta,
): EconomieOta {
  const prixNuit = borne(entree.prixNuitCentimes, 1, 1_000_000);
  const nuits = borne(entree.nuitsParAn, 1, 365);
  const commissionBp = borne(entree.commissionBp, 0, 5_000);
  const abonnement = borne(entree.abonnementMensuelCentimes, 0, 10_000_000);

  const caAnnuelCentimes = prixNuit * nuits;
  const commissionAnnuelleCentimes = Math.round(
    (caAnnuelCentimes * commissionBp) / 10_000,
  );
  const abonnementAnnuelCentimes = abonnement * 12;

  return {
    caAnnuelCentimes,
    commissionAnnuelleCentimes,
    abonnementAnnuelCentimes,
    economieAnnuelleCentimes:
      commissionAnnuelleCentimes - abonnementAnnuelCentimes,
  };
}
