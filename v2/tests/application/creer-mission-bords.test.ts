import { describe, expect, it } from "vitest";
import { CreerMission } from "@/application/use-cases/creer-mission";
import { LOGEMENT, TENANT } from "../helpers/identifiants-bords";
import { MissionRepositoryMemoire } from "../helpers/mission-repository-memoire";

const base = {
  tenantId: TENANT,
  logementId: LOGEMENT,
  assignedUserId: "user-presta",
  ref: "men-bords",
  type: "menage" as const,
  date: "2026-12-05",
  heure: "10:00",
  notes: null,
};

describe("CreerMission — bords", () => {
  it("refuse un logement manquant", async () => {
    await expect(
      new CreerMission(new MissionRepositoryMemoire()).executer({
        ...base,
        logementId: "",
      }),
    ).rejects.toMatchObject({ code: "MISSION_INVALIDE" });
  });

  it("refuse un prestataire manquant", async () => {
    await expect(
      new CreerMission(new MissionRepositoryMemoire()).executer({
        ...base,
        assignedUserId: "",
      }),
    ).rejects.toMatchObject({ code: "MISSION_INVALIDE" });
  });

  it("refuse des notes trop longues", async () => {
    await expect(
      new CreerMission(new MissionRepositoryMemoire()).executer({
        ...base,
        notes: "n".repeat(2_001),
      }),
    ).rejects.toMatchObject({ code: "MISSION_INVALIDE" });
  });

  it("ramène une heure et des notes vides à null", async () => {
    const mission = await new CreerMission(
      new MissionRepositoryMemoire(),
    ).executer({
      ...base,
      heure: "   ",
      notes: "   ",
    });
    expect(mission.heure).toBeNull();
    expect(mission.notes).toBeNull();
  });
});
