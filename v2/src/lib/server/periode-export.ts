/**
 * Période d'un export CSV, lue depuis l'URL.
 *
 * Deux formats coexistent :
 * - `?mois=AAAA-MM` (liens historiques et écrans mensuels) ;
 * - `?debut=AAAA-MM-JJ&fin=AAAA-MM-JJ` (période personnalisée, trimestre ou
 *   année calculés par l'écran Rapports).
 *
 * `fin` est inclusive côté URL, comme dans un formulaire de dates ; les
 * repositories qui attendent une borne exclusive reçoivent `finExclue`.
 */
import {
  ajouterJours,
  dateIsoValide,
  joursDuMois,
  moisCourant,
  moisValide,
} from "@/domain/calendrier";

export interface PeriodeExport {
  debut: string;
  finIncluse: string;
  finExclue: string;
  /** Suffixe de nom de fichier : `2026-03` ou `2026-01-15_2026-03-31`. */
  libelle: string;
}

export function periodeExportDepuisUrl(url: URL): PeriodeExport {
  const debutParam = url.searchParams.get("debut")?.trim() ?? "";
  const finParam = url.searchParams.get("fin")?.trim() ?? "";
  if (
    dateIsoValide(debutParam) &&
    dateIsoValide(finParam) &&
    debutParam <= finParam
  ) {
    return {
      debut: debutParam,
      finIncluse: finParam,
      finExclue: ajouterJours(finParam, 1),
      libelle: `${debutParam}_${finParam}`,
    };
  }

  const moisParam = url.searchParams.get("mois");
  const mois = moisParam && moisValide(moisParam) ? moisParam : moisCourant();
  const jours = joursDuMois(mois);
  const premier = jours[0]!;
  const dernier = jours[jours.length - 1]!;
  return {
    debut: premier,
    finIncluse: dernier,
    finExclue: ajouterJours(dernier, 1),
    libelle: mois,
  };
}
