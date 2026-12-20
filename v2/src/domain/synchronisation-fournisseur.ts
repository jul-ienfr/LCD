import { ajouterJours, dateIsoValide } from "./calendrier";
import { joursGap } from "./gap-nights";

export interface OccupationAri {
  debut: string;
  fin: string;
}

export interface TarifAri {
  date: string;
  prixCentimes: number;
}

export interface RestrictionSource {
  date: string;
  sejourMin: number | null;
  sejourMax: number | null;
  arriveeAutorisee: boolean | null;
  departAutorisee: boolean | null;
  stopSell: boolean | null;
}

export interface RestrictionAri {
  externalPropertyId: string;
  externalRoomTypeId?: string | null;
  externalRatePlanId?: string | null;
  date: string;
  sejourMin?: number;
  sejourMax?: number;
  arriveeAutorisee?: boolean;
  departAutorisee?: boolean;
  stopSell?: boolean;
}

export interface JourDisponibiliteAri {
  date: string;
  disponible: boolean;
  prixCentimes: number | null;
}

export interface CalendrierAri {
  debut: string;
  fin: string;
  disponibilites: JourDisponibiliteAri[];
  tarifs: TarifAri[];
}

/**
 * Construit un calendrier ARI minimal à partir des occupations locales.
 * La fin est exclusive, comme dans le reste de la V2.
 */
export function construireCalendrierAri(input: {
  debut: string;
  fin: string;
  occupations: readonly OccupationAri[];
  tarifs: readonly TarifAri[];
  cutoffJours?: number;
  bufferJours?: number;
  /** Remises de comblement de trou, la plus petite fenêtre gagne. */
  reglesGap?: readonly { nuitsMax: number; remiseBp: number }[];
  /** Plancher de vente par nuit, 0 = aucun. */
  plancherCentimes?: number;
}): CalendrierAri {
  if (
    !dateIsoValide(input.debut) ||
    !dateIsoValide(input.fin) ||
    input.debut >= input.fin
  ) {
    throw new Error("Période ARI invalide.");
  }

  const bufferJours = Math.max(0, Math.min(7, input.bufferJours ?? 0));
  // Le trou se mesure après le buffer de préparation : une nuit qui reste
  // bloquée pour le ménage ne doit pas être bradée comme une gap night.
  const occupationsGap =
    bufferJours > 0
      ? input.occupations.map((occupation) => ({
          debut: occupation.debut,
          fin: ajouterJours(occupation.fin, bufferJours),
        }))
      : input.occupations;
  const occupes = new Set<string>();
  for (const occupation of input.occupations) {
    if (
      !dateIsoValide(occupation.debut) ||
      !dateIsoValide(occupation.fin) ||
      occupation.debut >= occupation.fin
    ) {
      continue;
    }
    const debut = occupation.debut < input.debut ? input.debut : occupation.debut;
    const fin = occupation.fin > input.fin ? input.fin : occupation.fin;
    const finAvecBuffer =
      bufferJours > 0 && fin < input.fin
        ? ajouterJours(fin, bufferJours)
        : fin;
    const finLimite = finAvecBuffer > input.fin ? input.fin : finAvecBuffer;
    for (let date = debut; date < finLimite; date = ajouterJours(date, 1)) {
      occupes.add(date);
    }
  }

  const tarifsParDate = new Map<string, number>();
  for (const tarif of input.tarifs) {
    if (
      tarif.date >= input.debut &&
      tarif.date < input.fin &&
      dateIsoValide(tarif.date) &&
      Number.isInteger(tarif.prixCentimes) &&
      tarif.prixCentimes > 0
    ) {
      tarifsParDate.set(tarif.date, tarif.prixCentimes);
    }
  }

  // Un trou entre deux séjours se brade, sans jamais passer sous le plancher.
  const remiseGapParDate = new Map<string, number>();
  for (const regle of input.reglesGap ?? []) {
    if (
      !Number.isInteger(regle.nuitsMax) ||
      regle.nuitsMax < 1 ||
      regle.nuitsMax > 14 ||
      !Number.isInteger(regle.remiseBp) ||
      regle.remiseBp < 0 ||
      regle.remiseBp > 9_000
    ) {
      continue;
    }
    const gaps = joursGap({
      debut: input.debut,
      fin: input.fin,
      occupations: occupationsGap,
      nuitsMax: regle.nuitsMax,
    });
    for (const date of gaps) {
      const existante = remiseGapParDate.get(date);
      if (existante === undefined || regle.nuitsMax < existante) {
        remiseGapParDate.set(date, regle.nuitsMax);
      }
    }
  }
  const plancher =
    Number.isInteger(input.plancherCentimes) && input.plancherCentimes! > 0
      ? input.plancherCentimes!
      : 1;
  for (const [date, prix] of tarifsParDate) {
    const regle = (input.reglesGap ?? []).find(
      (candidate) => candidate.nuitsMax === remiseGapParDate.get(date),
    );
    if (!regle) continue;
    const remise = Math.max(
      1,
      Math.round((prix * (10_000 - regle.remiseBp)) / 10_000),
    );
    tarifsParDate.set(date, Math.max(plancher, remise));
  }

  const cutoffJours = Math.max(0, input.cutoffJours ?? 0);
  const limiteCutoff =
    cutoffJours > 0 ? ajouterJours(input.debut, cutoffJours) : input.debut;
  const disponibilites: JourDisponibiliteAri[] = [];
  for (let date = input.debut; date < input.fin; date = ajouterJours(date, 1)) {
    disponibilites.push({
      date,
      disponible: date >= limiteCutoff && !occupes.has(date),
      prixCentimes: tarifsParDate.get(date) ?? null,
    });
  }

  return {
    debut: input.debut,
    fin: input.fin,
    disponibilites,
    tarifs: [...tarifsParDate.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, prixCentimes]) => ({ date, prixCentimes })),
  };
}

export function construireRestrictionsAri(input: {
  debut: string;
  fin: string;
  restrictions: readonly RestrictionSource[];
  externalPropertyId: string;
  externalRoomTypeId?: string | null;
  externalRatePlanId?: string | null;
}): RestrictionAri[] {
  const resultat: RestrictionAri[] = [];
  for (const restriction of input.restrictions) {
    if (restriction.date < input.debut || restriction.date >= input.fin) {
      continue;
    }
    if (
      restriction.sejourMin === null &&
      restriction.sejourMax === null &&
      restriction.arriveeAutorisee === null &&
      restriction.departAutorisee === null &&
      restriction.stopSell === null
    ) {
      continue;
    }
    const sortie: RestrictionAri = {
      externalPropertyId: input.externalPropertyId,
      externalRoomTypeId: input.externalRoomTypeId,
      externalRatePlanId: input.externalRatePlanId,
      date: restriction.date,
    };
    if (restriction.sejourMin !== null) sortie.sejourMin = restriction.sejourMin;
    if (restriction.sejourMax !== null) sortie.sejourMax = restriction.sejourMax;
    if (restriction.arriveeAutorisee !== null) {
      sortie.arriveeAutorisee = restriction.arriveeAutorisee;
    }
    if (restriction.departAutorisee !== null) {
      sortie.departAutorisee = restriction.departAutorisee;
    }
    if (restriction.stopSell !== null) {
      sortie.stopSell = restriction.stopSell;
    }
    resultat.push(sortie);
  }
  return resultat.sort((a, b) => a.date.localeCompare(b.date));
}
