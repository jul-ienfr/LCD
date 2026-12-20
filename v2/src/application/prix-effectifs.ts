import { ajouterJours } from "@/domain/calendrier";
import { joursGap, type Occupation } from "@/domain/gap-nights";
import {
  appliquerRemiseSejour,
  calculerPrixNuit,
  type RegleGapNight,
  type RegleLastMinute,
  type RegleRemiseSejour,
  type Saison,
} from "@/domain/tarification";

export interface TarifPrix {
  date: string;
  prixCentimes: number;
}

/**
 * Règle last-minute la plus précise pour une date : la règle du logement
 * prime sur la règle globale, puis la fenêtre la plus courte.
 */
export function choisirRegleLastMinute(
  regles: readonly RegleLastMinute[],
  date: string,
  logementId: string,
  aujourdHui: string,
): RegleLastMinute | null {
  const candidates = regles.filter(
    (regle) =>
      regle.actif &&
      date >= aujourdHui &&
      date <= ajouterJours(aujourdHui, regle.joursAvant),
  );
  if (candidates.length === 0) return null;
  return (
    [...candidates].sort((a, b) => {
      const specificite =
        (a.logementId === logementId ? 0 : 1) -
        (b.logementId === logementId ? 0 : 1);
      return specificite !== 0 ? specificite : a.joursAvant - b.joursAvant;
    })[0]!
  );
}

/**
 * Applique saisons et last-minute à une liste de tarifs datés. Utilisé par
 * le devis direct et par l'aperçu public pour que le prix affiché soit
 * exactement celui qui sera facturé.
 */
export function appliquerReglesPrix<T extends TarifPrix>(
  tarifs: readonly T[],
  params: {
    saisons: readonly Saison[];
    reglesLastMinute: readonly RegleLastMinute[];
    reglesGap?: readonly RegleGapNight[];
    occupations?: readonly Occupation[];
    plancherCentimes?: number;
    logementId: string;
    aujourdHui: string;
  },
): (T & { detail?: string[] })[] {
  const reglesGap = (params.reglesGap ?? []).filter((regle) => regle.actif);
  if (
    params.saisons.length === 0 &&
    params.reglesLastMinute.length === 0 &&
    reglesGap.length === 0
  ) {
    return [...tarifs];
  }

  // Un trou entre deux séjours est éligible à la règle de plus petite
  // fenêtre. Sans occupations connues, aucun gap n'est appliqué.
  const regleGapParDate = new Map<string, RegleGapNight>();
  if (params.occupations && params.occupations.length > 0 && reglesGap.length > 0) {
    const dates = tarifs.map((tarif) => tarif.date).sort();
    const debut = dates[0];
    const fin = dates.length > 0 ? ajouterJours(dates[dates.length - 1]!, 1) : null;
    if (debut && fin) {
      for (const regle of reglesGap) {
        const gaps = joursGap({
          debut,
          fin,
          occupations: params.occupations,
          nuitsMax: regle.nuitsMax,
        });
        for (const date of gaps) {
          const existante = regleGapParDate.get(date);
          if (!existante || regle.nuitsMax < existante.nuitsMax) {
            regleGapParDate.set(date, regle);
          }
        }
      }
    }
  }

  return tarifs.map((tarif) => {
    const regle = choisirRegleLastMinute(
      params.reglesLastMinute,
      tarif.date,
      params.logementId,
      params.aujourdHui,
    );
    const detail = calculerPrixNuit({
      date: tarif.date,
      baseCentimes: tarif.prixCentimes,
      logementId: params.logementId,
      saisons: params.saisons,
      regleLastMinute: regle,
      regleGap: regleGapParDate.get(tarif.date) ?? null,
      aujourdHui: params.aujourdHui,
      plancherCentimes: params.plancherCentimes,
    });
    return { ...tarif, prixCentimes: detail.finalCentimes, detail: detail.etapes };
  });
}

/**
 * Remise long séjour applicable : le palier le plus haut atteint, puis la
 * remise la plus forte.
 */
export function choisirRemiseSejour(
  remises: readonly RegleRemiseSejour[],
  nuits: number,
): RegleRemiseSejour | null {
  const candidates = remises.filter(
    (regle) => regle.actif && nuits >= regle.nuitsMin,
  );
  if (candidates.length === 0) return null;
  return (
    [...candidates].sort((a, b) => {
      if (a.nuitsMin !== b.nuitsMin) return b.nuitsMin - a.nuitsMin;
      return b.remiseBp - a.remiseBp;
    })[0]!
  );
}

/** Applique la remise long séjour à chaque nuit, sans passer sous le plancher. */
export function appliquerRemiseSejourTarifs<T extends TarifPrix>(
  tarifs: readonly T[],
  nuits: number,
  regle: RegleRemiseSejour | null,
  plancherCentimes = 1,
): T[] {
  if (!regle) return [...tarifs];
  return tarifs.map((tarif) => ({
    ...tarif,
    prixCentimes: Math.max(
      plancherCentimes,
      appliquerRemiseSejour(tarif.prixCentimes, nuits, regle),
    ),
  }));
}
