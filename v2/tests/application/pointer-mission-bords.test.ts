import { describe, expect, it } from "vitest";
import { CreerMission } from "@/application/use-cases/creer-mission";
import { PointerMission } from "@/application/use-cases/pointer-mission";
import { MissionRepositoryMemoire } from "../helpers/mission-repository-memoire";

const tenantId = "t-miss0001";
const logementId = "l-miss0002";
const MAINTENANT = new Date("2026-12-05T10:00:00Z");

const base = {
  tenantId,
  logementId,
  assignedUserId: "user-presta",
  ref: "men-0002",
  type: "menage" as const,
  date: "2026-12-05",
  heure: "10:00",
  notes: null,
};

describe("PointerMission — sens et pointages impossibles", () => {
  it("refuse un sens de pointage inconnu", async () => {
    const repo = new MissionRepositoryMemoire();
    const mission = await new CreerMission(repo).executer(base);
    await expect(
      new PointerMission(repo).executer({
        tenantId,
        missionId: mission.id,
        sens: "milieu" as never,
        maintenant: MAINTENANT,
      }),
    ).rejects.toMatchObject({ code: "MISSION_INVALIDE" });
  });

  it("refuse un début sur une mission déjà terminée", async () => {
    const repo = new MissionRepositoryMemoire();
    const mission = await new CreerMission(repo).executer(base);
    await repo.changerStatut(tenantId, mission.id, "terminee");
    await expect(
      new PointerMission(repo).executer({
        tenantId,
        missionId: mission.id,
        sens: "debut",
        maintenant: MAINTENANT,
      }),
    ).rejects.toMatchObject({ code: "MISSION_INVALIDE" });
  });

  it("échoue quand le dépôt ne persiste pas le pointage de début", async () => {
    const repo = new MissionRepositoryMemoire();
    const mission = await new CreerMission(repo).executer(base);
    const sansPointage = Object.assign(
      Object.create(Object.getPrototypeOf(repo)) as typeof repo,
      {
        trouverParId: (t: string, id: string) => repo.trouverParId(t, id),
        pointerDebut: async () => null,
        pointerFin: async () => null,
      },
    );
    await expect(
      new PointerMission(sansPointage).executer({
        tenantId,
        missionId: mission.id,
        sens: "debut",
        maintenant: MAINTENANT,
      }),
    ).rejects.toMatchObject({ code: "MISSION_INVALIDE" });
  });

  it("échoue quand le dépôt ne persiste pas le pointage de fin", async () => {
    const repo = new MissionRepositoryMemoire();
    const mission = await new CreerMission(repo).executer(base);
    await new PointerMission(repo).executer({
      tenantId,
      missionId: mission.id,
      sens: "debut",
      maintenant: MAINTENANT,
    });
    const sansFin = Object.assign(
      Object.create(Object.getPrototypeOf(repo)) as typeof repo,
      {
        trouverParId: (t: string, id: string) => repo.trouverParId(t, id),
        pointerFin: async () => null,
      },
    );
    await expect(
      new PointerMission(sansFin).executer({
        tenantId,
        missionId: mission.id,
        sens: "fin",
        maintenant: new Date(MAINTENANT.getTime() + 60_000),
      }),
    ).rejects.toMatchObject({ code: "MISSION_INVALIDE" });
  });

  it("ignore le rejeu d'un pointage de fin déjà enregistré", async () => {
    const repo = new MissionRepositoryMemoire();
    const mission = await new CreerMission(repo).executer(base);
    const uc = new PointerMission(repo);
    await uc.executer({
      tenantId,
      missionId: mission.id,
      sens: "debut",
      maintenant: MAINTENANT,
    });
    const fin = new Date(MAINTENANT.getTime() + 90 * 60_000);
    const premier = await uc.executer({
      tenantId,
      missionId: mission.id,
      sens: "fin",
      maintenant: fin,
    });
    const rejeu = await uc.executer({
      tenantId,
      missionId: mission.id,
      sens: "fin",
      maintenant: new Date(fin.getTime() + 60_000),
    });
    expect(rejeu.mission.finReelle?.toISOString()).toBe(
      premier.mission.finReelle?.toISOString(),
    );
    expect(rejeu.dureeReelleMinutes).toBe(90);
  });

  it("refuse une fin sur une mission annulée", async () => {
    const repo = new MissionRepositoryMemoire();
    const mission = await new CreerMission(repo).executer(base);
    await repo.changerStatut(tenantId, mission.id, "annulee");
    await expect(
      new PointerMission(repo).executer({
        tenantId,
        missionId: mission.id,
        sens: "fin",
        maintenant: MAINTENANT,
      }),
    ).rejects.toMatchObject({ code: "MISSION_INVALIDE" });
  });
});
