import { describe, expect, it } from "vitest";
import type { MissionRepository } from "@/application/ports/mission-repository";
import { CreerMission } from "@/application/use-cases/creer-mission";
import { PointerMission } from "@/application/use-cases/pointer-mission";
import {
  RefuserPreuveIntervention,
  SoumettrePreuveIntervention,
  ValiderPreuveIntervention,
} from "@/application/use-cases/preuve-intervention";
import { LOGEMENT, TENANT } from "../helpers/identifiants-bords";
import { MissionRepositoryMemoire } from "../helpers/mission-repository-memoire";
import { PreuveInterventionRepositoryMemoire } from "../helpers/preuve-intervention-repository-memoire";

const tenantId = TENANT;
const prestaId = "user-presta";

const base = {
  tenantId,
  logementId: LOGEMENT,
  assignedUserId: prestaId,
  ref: "men-0001",
  type: "menage" as const,
  date: "2026-12-05",
  heure: "10:00",
  notes: null,
};

const MAINTENANT = new Date("2026-12-05T10:00:00Z");

/** Mission terminée et pointée : état de départ d'une soumission. */
async function missionTerminee() {
  const missions = new MissionRepositoryMemoire();
  const mission = await new CreerMission(missions).executer(base);
  const pointage = new PointerMission(missions);
  await pointage.executer({
    tenantId,
    missionId: mission.id,
    sens: "debut",
    maintenant: MAINTENANT,
  });
  await pointage.executer({
    tenantId,
    missionId: mission.id,
    sens: "fin",
    maintenant: new Date(MAINTENANT.getTime() + 90 * 60_000),
  });
  return missions;
}

/** Même dépôt, mais la mutation de preuve visée renvoie null. */
function depotSansMutation(
  inner: MissionRepositoryMemoire,
  methode: "soumettrePreuve" | "validerPreuve" | "refuserPreuve",
): MissionRepository {
  return {
    creer: inner.creer.bind(inner),
    listerParMois: inner.listerParMois.bind(inner),
    listerParPrestataire: inner.listerParPrestataire.bind(inner),
    listerParLogement: inner.listerParLogement.bind(inner),
    trouverParId: inner.trouverParId.bind(inner),
    changerStatut: inner.changerStatut.bind(inner),
    assigner: inner.assigner.bind(inner),
    pointerDebut: inner.pointerDebut.bind(inner),
    pointerFin: inner.pointerFin.bind(inner),
    soumettrePreuve:
      methode === "soumettrePreuve"
        ? async () => null
        : inner.soumettrePreuve.bind(inner),
    validerPreuve:
      methode === "validerPreuve"
        ? async () => null
        : inner.validerPreuve.bind(inner),
    refuserPreuve:
      methode === "refuserPreuve"
        ? async () => null
        : inner.refuserPreuve.bind(inner),
  };
}

describe("preuve d'intervention — mutations impossibles", () => {
  it("signale une soumission impossible", async () => {
    const missions = await missionTerminee();
    const repo = depotSansMutation(missions, "soumettrePreuve");
    await expect(
      new SoumettrePreuveIntervention(
        repo,
        new PreuveInterventionRepositoryMemoire(),
      ).executer({
        tenantId,
        missionId: (await missions.listerParPrestataire(tenantId, prestaId))[0]!.id,
        qui: prestaId,
        maintenant: MAINTENANT,
      }),
    ).rejects.toMatchObject({ code: "PREUVE_INVALIDE" });
  });

  it("signale une validation impossible", async () => {
    const missions = await missionTerminee();
    const missionId = (await missions.listerParPrestataire(tenantId, prestaId))[0]!.id;
    await new SoumettrePreuveIntervention(
      missions,
      new PreuveInterventionRepositoryMemoire(),
    ).executer({ tenantId, missionId, qui: prestaId, maintenant: MAINTENANT });

    const repo = depotSansMutation(missions, "validerPreuve");
    await expect(
      new ValiderPreuveIntervention(
        repo,
        new PreuveInterventionRepositoryMemoire(),
      ).executer({
        tenantId,
        missionId,
        qui: "gerante",
        maintenant: MAINTENANT,
      }),
    ).rejects.toMatchObject({ code: "PREUVE_INVALIDE" });
  });

  it("signale un refus impossible", async () => {
    const missions = await missionTerminee();
    const missionId = (await missions.listerParPrestataire(tenantId, prestaId))[0]!.id;
    await new SoumettrePreuveIntervention(
      missions,
      new PreuveInterventionRepositoryMemoire(),
    ).executer({ tenantId, missionId, qui: prestaId, maintenant: MAINTENANT });

    const repo = depotSansMutation(missions, "refuserPreuve");
    await expect(
      new RefuserPreuveIntervention(
        repo,
        new PreuveInterventionRepositoryMemoire(),
      ).executer({
        tenantId,
        missionId,
        motif: "Sols encore sales à revoir.",
        qui: "gerante",
        maintenant: MAINTENANT,
      }),
    ).rejects.toMatchObject({ code: "PREUVE_INVALIDE" });
  });
});
