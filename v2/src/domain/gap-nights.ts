import { ajouterJours, dateIsoValide } from "./calendrier";

export interface Occupation {
  debut: string;
  fin: string;
}

/**
 * Dates libres qui comblent un trou entre deux occupations : la veille et le
 * lendemain sont occupés, et le trou ne dépasse pas `nuitsMax`. Les bords de
 * la période ne comptent pas comme des trous (on ne brade pas une ouverture
 * de calendrier).
 */
export function joursGap(input: {
  debut: string;
  fin: string;
  occupations: readonly Occupation[];
  nuitsMax: number;
}): Set<string> {
  if (
    !dateIsoValide(input.debut) ||
    !dateIsoValide(input.fin) ||
    input.debut >= input.fin
  ) {
    throw new Error("Période gap invalide.");
  }
  const nuitsMax = Math.max(1, Math.min(14, Math.round(input.nuitsMax)));
  const occupes = new Set<string>();
  for (const occupation of input.occupations) {
    if (
      !dateIsoValide(occupation.debut) ||
      !dateIsoValide(occupation.fin) ||
      occupation.debut >= occupation.fin
    ) {
      continue;
    }
    for (
      let date = occupation.debut;
      date < occupation.fin;
      date = ajouterJours(date, 1)
    ) {
      occupes.add(date);
    }
  }

  const gaps = new Set<string>();
  let date = input.debut;
  while (date < input.fin) {
    if (occupes.has(date)) {
      date = ajouterJours(date, 1);
      continue;
    }
    const trou: string[] = [];
    let curseur = date;
    while (curseur < input.fin && !occupes.has(curseur)) {
      trou.push(curseur);
      curseur = ajouterJours(curseur, 1);
    }
    const veille = ajouterJours(date, -1);
    const lendemain = curseur;
    if (
      trou.length <= nuitsMax &&
      veille >= input.debut &&
      occupes.has(veille) &&
      lendemain < input.fin &&
      occupes.has(lendemain)
    ) {
      for (const jour of trou) gaps.add(jour);
    }
    date = curseur;
  }
  return gaps;
}
