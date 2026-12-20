/**
 * Indicateurs des missions d'intervention : volume, avancement, preuves et
 * durée. Domaine pur, sans base ni horloge système.
 */
import {
  dureePrevueMinutes,
  dureeReelleMinutes,
  ecartDureeMinutes,
} from "./pointage";
import { TYPES_MISSION, type Mission, type TypeMission } from "./mission";

export interface ResumeMissions {
  total: number;
  planifiees: number;
  enCours: number;
  terminees: number;
  annulees: number;
  parType: { type: TypeMission; total: number; terminees: number }[];
  preuves: {
    aSoumettre: number;
    enAttente: number;
    validees: number;
    refusees: number;
    /** Refus / preuves traitées (validées + refusées) ; `null` sans preuve traitée. */
    tauxRefus: number | null;
  };
  /** Durée réelle moyenne des missions pointées ; `null` sans pointage complet. */
  dureeMoyenneMinutes: number | null;
  /** Écart moyen réel − prévu ; `null` sans pointage complet. */
  ecartMoyenMinutes: number | null;
}

export function resumerMissions(
  missions: readonly Pick<
    Mission,
    | "type"
    | "statut"
    | "dureePrevueMinutes"
    | "debutReel"
    | "finReelle"
    | "preuveStatut"
  >[],
): ResumeMissions {
  const parType = new Map<TypeMission, { total: number; terminees: number }>();
  for (const type of TYPES_MISSION) parType.set(type, { total: 0, terminees: 0 });

  let planifiees = 0;
  let enCours = 0;
  let terminees = 0;
  let annulees = 0;
  let aSoumettre = 0;
  let enAttente = 0;
  let validees = 0;
  let refusees = 0;
  const durees: number[] = [];
  const ecarts: number[] = [];

  for (const mission of missions) {
    // `TYPES_MISSION` couvre toutes les valeurs du type : l'entrée existe.
    const type = parType.get(mission.type)!;
    type.total += 1;
    if (mission.statut === "planifiee") planifiees += 1;
    if (mission.statut === "en_cours") enCours += 1;
    if (mission.statut === "terminee") {
      terminees += 1;
      type.terminees += 1;
    }
    if (mission.statut === "annulee") annulees += 1;
    parType.set(mission.type, type);

    if (mission.preuveStatut === "a_soumettre") aSoumettre += 1;
    if (mission.preuveStatut === "soumise") enAttente += 1;
    if (mission.preuveStatut === "validee") validees += 1;
    if (mission.preuveStatut === "refusee") refusees += 1;

    if (mission.debutReel && mission.finReelle) {
      const reelle = dureeReelleMinutes(mission.debutReel, mission.finReelle);
      durees.push(reelle);
      ecarts.push(
        ecartDureeMinutes(
          reelle,
          dureePrevueMinutes(mission.type, mission.dureePrevueMinutes),
        ),
      );
    }
  }

  const moyenne = (valeurs: number[]): number | null =>
    valeurs.length > 0
      ? Math.round(
          (valeurs.reduce((total, valeur) => total + valeur, 0) /
            valeurs.length) *
            10,
        ) / 10
      : null;
  const traitees = validees + refusees;

  return {
    total: missions.length,
    planifiees,
    enCours,
    terminees,
    annulees,
    parType: [...parType]
      .map(([type, valeurs]) => ({ type, ...valeurs }))
      .filter((ligne) => ligne.total > 0),
    preuves: {
      aSoumettre,
      enAttente,
      validees,
      refusees,
      tauxRefus: traitees > 0 ? refusees / traitees : null,
    },
    dureeMoyenneMinutes: moyenne(durees),
    ecartMoyenMinutes: moyenne(ecarts),
  };
}