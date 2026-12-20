/**
 * Indicateurs du portail propriétaire : rendement, vacance et projection.
 *
 * Domaine pur. Le net reprend la définition du relevé (CA − commission −
 * charges) ; le rendement compare ce net au CA et aux nuits vendues, jamais à
 * un revenu brut qui masquerait les frais de gestion.
 */

export interface IndicateursRendement {
  netCentimes: number;
  /** Net / CA, entre 0 et 1 ; `null` sans CA. Peut être négatif. */
  rendementNet: number | null;
  /** Net par nuit vendue ; `null` sans nuit. */
  netParNuitCentimes: number | null;
  tauxOccupation: number | null;
  /** Part des nuits disponibles non vendues ; `null` sans disponibilité. */
  tauxVacance: number | null;
}

export function indicateursRendement(input: {
  caCentimes: number;
  commissionCentimes: number;
  chargesCentimes: number;
  nuitsVendues: number;
  nuitsDisponibles: number;
}): IndicateursRendement {
  const netCentimes =
    input.caCentimes - input.commissionCentimes - input.chargesCentimes;
  const tauxOccupation =
    input.nuitsDisponibles > 0
      ? input.nuitsVendues / input.nuitsDisponibles
      : null;
  return {
    netCentimes,
    rendementNet:
      input.caCentimes > 0 ? netCentimes / input.caCentimes : null,
    netParNuitCentimes:
      input.nuitsVendues > 0
        ? Math.round(netCentimes / input.nuitsVendues)
        : null,
    tauxOccupation,
    tauxVacance: tauxOccupation === null ? null : 1 - tauxOccupation,
  };
}

export interface ProjectionNetMois {
  /** AAAA-MM. */
  mois: string;
  caTotalCentimes: number;
  commissionCentimes: number;
  chargesCentimes: number;
  netCentimes: number;
}

/**
 * Somme des projections par logement, puis net propriétaire par mois.
 *
 * Chaque logement garde son taux de commission : une projection à un taux
 * moyen mélangerait des mandats différents et fausserait le net.
 */
export function agregerProjectionNet(
  parLogement: readonly {
    commissionBp: number;
    chargesMensuellesCentimes: number;
    mois: readonly { mois: string; caTotalCentimes: number }[];
  }[],
  calculerCommission: (caCentimes: number, commissionBp: number) => number,
): ProjectionNetMois[] {
  const parMois = new Map<
    string,
    { ca: number; commission: number; charges: number }
  >();
  for (const logement of parLogement) {
    for (const point of logement.mois) {
      const acc = parMois.get(point.mois) ?? {
        ca: 0,
        commission: 0,
        charges: 0,
      };
      acc.ca += point.caTotalCentimes;
      acc.commission += calculerCommission(
        point.caTotalCentimes,
        logement.commissionBp,
      );
      acc.charges += logement.chargesMensuellesCentimes;
      parMois.set(point.mois, acc);
    }
  }
  return [...parMois]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([mois, acc]) => ({
      mois,
      caTotalCentimes: acc.ca,
      commissionCentimes: acc.commission,
      chargesCentimes: acc.charges,
      netCentimes: acc.ca - acc.commission - acc.charges,
    }));
}