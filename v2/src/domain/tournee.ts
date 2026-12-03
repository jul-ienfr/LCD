// FR-056 — ordonnancement d'une tournée d'interventions.
//
// La V2 ne stocke pas de coordonnées GPS : l'optimisation s'appuie sur les
// zones opérationnelles et l'adresse normalisée. Deux visites à la même
// adresse ne coûtent rien, deux visites dans la même zone coûtent un trajet
// court, deux zones différentes un trajet long. Les rendez-vous à heure fixe
// sont respectés ; les visites sans heure sont insérées au plus près.

import { heureValide } from "./mission";

export interface VisiteTournee {
  id: string;
  logementId: string;
  adresse: string | null;
  zoneId: string | null;
  /** Heure de rendez-vous `HH:MM`, ou `null` si la visite est souple. */
  heure: string | null;
  dureeMinutes: number | null;
}

export interface EtapeTournee extends VisiteTournee {
  ordre: number;
  arrivee: string;
  depart: string;
  trajetMinutes: number;
  /** Vrai si l'arrivée dépasse l'heure de rendez-vous. */
  enRetard: boolean;
}

export interface Tournee {
  etapes: EtapeTournee[];
  fin: string;
  trajetTotalMinutes: number;
  enRetard: number;
}

export interface OptionsTournee {
  heureDebut?: string;
  dureeDefautMinutes?: number;
  /** Coût d'un trajet dans la même zone, en minutes. */
  trajetMemeZoneMinutes?: number;
  /** Coût d'un trajet entre deux zones différentes, en minutes. */
  trajetAutreZoneMinutes?: number;
  /** Coût lorsque la zone d'un point est inconnue. */
  trajetInconnuMinutes?: number;
}

const DEFAUT = {
  heureDebut: "08:00",
  dureeDefautMinutes: 60,
  trajetMemeZoneMinutes: 10,
  trajetAutreZoneMinutes: 30,
  trajetInconnuMinutes: 20,
} as const;

function minutesDepuisHeure(heure: string): number | null {
  if (!heureValide(heure)) return null;
  const [h, m] = heure.split(":").map(Number);
  return h! * 60 + m!;
}

function heureDepuisMinutes(minutes: number): string {
  const normalise = Math.max(0, Math.round(minutes));
  const h = Math.floor(normalise / 60);
  const m = normalise % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

function normaliserAdresse(adresse: string | null): string | null {
  if (!adresse) return null;
  const valeur = adresse
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return valeur || null;
}

function coutTrajet(
  depuis: VisiteTournee | null,
  vers: VisiteTournee,
  options: Required<OptionsTournee>,
): number {
  if (!depuis) return 0;
  const adresseDepuis = normaliserAdresse(depuis.adresse);
  const adresseVers = normaliserAdresse(vers.adresse);
  if (adresseDepuis && adresseDepuis === adresseVers) return 0;
  if (depuis.zoneId && vers.zoneId) {
    return depuis.zoneId === vers.zoneId
      ? options.trajetMemeZoneMinutes
      : options.trajetAutreZoneMinutes;
  }
  return options.trajetInconnuMinutes;
}

function duree(visite: VisiteTournee, defaut: number): number {
  return visite.dureeMinutes && visite.dureeMinutes > 0
    ? Math.trunc(visite.dureeMinutes)
    : defaut;
}

/**
 * Ordonne les visites :
 * 1. les rendez-vous à heure fixe sont triés par heure ;
 * 2. avant chaque rendez-vous, les visites souples qui « tiennent » sont
 *    insérées par proximité ;
 * 3. les visites restantes sont ajoutées après le dernier rendez-vous, par
 *    proximité.
 *
 * Le résultat est déterministe : à coût égal, la référence de logement puis
 * l'identifiant départagent.
 */
export function optimiserTournee(
  visites: readonly VisiteTournee[],
  options: OptionsTournee = {},
): Tournee {
  const reglages: Required<OptionsTournee> = {
    heureDebut: options.heureDebut ?? DEFAUT.heureDebut,
    dureeDefautMinutes:
      options.dureeDefautMinutes ?? DEFAUT.dureeDefautMinutes,
    trajetMemeZoneMinutes:
      options.trajetMemeZoneMinutes ?? DEFAUT.trajetMemeZoneMinutes,
    trajetAutreZoneMinutes:
      options.trajetAutreZoneMinutes ?? DEFAUT.trajetAutreZoneMinutes,
    trajetInconnuMinutes:
      options.trajetInconnuMinutes ?? DEFAUT.trajetInconnuMinutes,
  };

  const fixes = visites
    .filter((visite) => visite.heure && heureValide(visite.heure))
    .slice()
    .sort(
      (a, b) =>
        a.heure!.localeCompare(b.heure!) ||
        (a.zoneId || "").localeCompare(b.zoneId || "") ||
        a.id.localeCompare(b.id),
    );
  const libres = visites
    .filter((visite) => !visite.heure || !heureValide(visite.heure))
    .slice()
    .sort((a, b) => a.id.localeCompare(b.id));

  let temps = minutesDepuisHeure(reglages.heureDebut) ?? 8 * 60;
  let position: VisiteTournee | null = null;
  let trajetTotalMinutes = 0;
  let enRetard = 0;
  const etapes: EtapeTournee[] = [];

  const ajouter = (
    visite: VisiteTournee,
    trajet: number,
    arrivee: number,
    depart: number,
    retard: boolean,
  ) => {
    etapes.push({
      ...visite,
      ordre: etapes.length + 1,
      arrivee: heureDepuisMinutes(arrivee),
      depart: heureDepuisMinutes(depart),
      trajetMinutes: trajet,
      enRetard: retard,
    });
    temps = depart;
    position = visite;
    trajetTotalMinutes += trajet;
    if (retard) enRetard += 1;
  };

  const prochainLibre = (
    limite: number | null,
    cible: VisiteTournee | null,
  ): VisiteTournee | null => {
    let meilleur: VisiteTournee | null = null;
    let meilleureCle = "";
    for (const candidat of libres) {
      const trajet = coutTrajet(position, candidat, reglages);
      const depart =
        temps + trajet + duree(candidat, reglages.dureeDefautMinutes);
      const marge = cible ? coutTrajet(candidat, cible, reglages) : 0;
      if (limite !== null && depart + marge > limite) continue;
      const cle = `${String(trajet).padStart(6, "0")}:${candidat.logementId}:${candidat.id}`;
      if (!meilleur || cle < meilleureCle) {
        meilleur = candidat;
        meilleureCle = cle;
      }
    }
    return meilleur;
  };

  const retirer = (visite: VisiteTournee) => {
    // Le candidat vient toujours de `libres` : il y est forcément présent.
    libres.splice(libres.indexOf(visite), 1);
  };

  for (const fixe of fixes) {
    const heureFixe = minutesDepuisHeure(fixe.heure!)!;

    // Insère les visites souples qui finissent avant le rendez-vous.
    for (;;) {
      const candidat = prochainLibre(heureFixe, fixe);
      if (!candidat) break;
      const trajet = coutTrajet(position, candidat, reglages);
      const arrivee = temps + trajet;
      const depart =
        arrivee + duree(candidat, reglages.dureeDefautMinutes);
      retirer(candidat);
      ajouter(candidat, trajet, arrivee, depart, false);
    }

    const trajet = coutTrajet(position, fixe, reglages);
    const arrivee = temps + trajet;
    const retard = arrivee > heureFixe;
    const debut = Math.max(arrivee, heureFixe);
    const depart = debut + duree(fixe, reglages.dureeDefautMinutes);
    ajouter(fixe, trajet, arrivee, depart, retard);
  }

  // Visites restantes : plus proche voisin.
  while (libres.length > 0) {
    // Sans limite ni cible, `prochainLibre` retourne toujours un candidat.
    const candidat = prochainLibre(null, null)!;
    const trajet = coutTrajet(position, candidat, reglages);
    const arrivee = temps + trajet;
    const depart = arrivee + duree(candidat, reglages.dureeDefautMinutes);
    retirer(candidat);
    ajouter(candidat, trajet, arrivee, depart, false);
  }

  return {
    etapes,
    fin: heureDepuisMinutes(temps),
    trajetTotalMinutes,
    enRetard,
  };
}
