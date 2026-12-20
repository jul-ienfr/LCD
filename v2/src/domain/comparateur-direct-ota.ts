/**
 * Comparateur direct vs OTA (spec 009, US8 / T165).
 *
 * Compare deux prix saisis pour le même séjour. Aucun prix n'est inventé ni
 * relevé automatiquement : l'hôte ou le visiteur entre les deux montants, le
 * calcul se limite à l'écart et au pourcentage.
 */

export interface ComparaisonPrix {
  directCentimes: number;
  otaCentimes: number;
  differenceCentimes: number;
  /** Écart en pourcentage du prix OTA, arrondi à l'entier. */
  pourcentage: number;
  moinsCher: "direct" | "ota" | "egal";
}

export function comparerPrixDirectOta(
  directCentimes: number,
  otaCentimes: number,
): ComparaisonPrix {
  const direct = Math.max(0, Math.round(directCentimes));
  const ota = Math.max(0, Math.round(otaCentimes));
  const difference = ota - direct;

  if (direct === 0 || ota === 0) {
    return {
      directCentimes: direct,
      otaCentimes: ota,
      differenceCentimes: difference,
      pourcentage: 0,
      moinsCher: "egal",
    };
  }

  return {
    directCentimes: direct,
    otaCentimes: ota,
    differenceCentimes: difference,
    pourcentage: Math.round((difference / ota) * 100),
    moinsCher:
      difference > 0 ? "direct" : difference < 0 ? "ota" : "egal",
  };
}
