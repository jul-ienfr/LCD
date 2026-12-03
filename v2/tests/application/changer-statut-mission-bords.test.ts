import { describe, expect, it } from "vitest";
import type { MissionRepository } from "@/application/ports/mission-repository";
import { ChangerStatutMission } from "@/application/use-cases/changer-statut-mission";
import { CreerMission } from "@/application/use-cases/creer-mission";
import { INCONNU, LOGEMENT, TENANT } from "../helpers/identifiants-bords";
import { MissionRepositoryMemoire } from "../helpers/mission-repository-memoire";

const tenantId = TENANT;
const logementId = LOGEMENT;

const base = {
  tenantId,
  logementId,
  assignedUserId: "user-presta",
  ref: "men-0001",
  type: "menage" as const,
  date: "2026-12-05",
  heure: "10:00",
  notes: null,
};

describe("ChangerStatutMission — bords", () => {
  it("refuse une mission introuvable", async () => {
    await expect(
      new ChangerStatutMission(new MissionRepositoryMemoire()).executer({
        tenantId,
        missionId: INCONNU,
        statut: "en_cours",
      }),
    ).rejects.toMatchObject({ code: "MISSION_INVALIDE" });
  });

  it("ne change rien si le statut est déjà le statut courant", async () => {
    const repo = new MissionRepositoryMemoire();
    const mission = await new CreerMission(repo).executer(base);
    const resultat = await new ChangerStatutMission(repo).executer({
      tenantId,
      missionId: mission.id,
      statut: "planifiee",
    });
    expect(resultat.id).toBe(mission.id);
    expect(resultat.statut).toBe("planifiee");
  });

  it("refuse une transition interdite", async () => {
    const repo = new MissionRepositoryMemoire();
    const mission = await new CreerMission(repo).executer(base);
    await expect(
      new ChangerStatutMission(repo).executer({
        tenantId,
        missionId: mission.id,
        statut: "terminee",
      }),
    ).rejects.toMatchObject({ code: "MISSION_INVALIDE" });
  });

  it("refuse quand la mise à jour retourne null", async () => {
    const memo = new MissionRepositoryMemoire();
    const mission = await new CreerMission(memo).executer(base);
    const repo = {
      creer: memo.creer.bind(memo),
      listerParMois: memo.listerParMois.bind(memo),
      listerParPrestataire: memo.listerParPrestataire.bind(memo),
      listerParLogement: memo.listerParLogement.bind(memo),
      trouverParId: memo.trouverParId.bind(memo),
      changerStatut: async () => null,
      assigner: memo.assigner.bind(memo),
      pointerDebut: memo.pointerDebut.bind(memo),
      pointerFin: memo.pointerFin.bind(memo),
      soumettrePreuve: memo.soumettrePreuve.bind(memo),
      validerPreuve: memo.validerPreuve.bind(memo),
      refuserPreuve: memo.refuserPreuve.bind(memo),
    } satisfies MissionRepository;
    await expect(
      new ChangerStatutMission(repo).executer({
        tenantId,
        missionId: mission.id,
        statut: "en_cours",
      }),
    ).rejects.toMatchObject({ code: "MISSION_INVALIDE" });
  });
});
