import { describe, expect, it } from "vitest";
import { DeposerQuestionnaire } from "@/application/use-cases/questionnaire";
import type { QuestionnairesRepository } from "@/application/ports/questionnaires-repository";
import type { ReservationRepository } from "@/application/ports/reservation-repository";

/**
 * Questionnaire de séjour — cas limites (couverture 100 %, FR-030) :
 * référence invalide refusée avant toute lecture.
 */

describe("DeposerQuestionnaire — cas limites", () => {
  it("refuse une référence invalide", async () => {
    const uc = new DeposerQuestionnaire(
      {} as unknown as QuestionnairesRepository,
      {} as unknown as ReservationRepository,
    );

    await expect(
      uc.executer({
        tenantId: "t1",
        reservationId: "r1",
        ref: "ab",
        notes: { accueil: 5, proprete: 4, equipement: 4, literie: 5, communication: 3 },
      }),
    ).rejects.toMatchObject({ code: "QUESTIONNAIRE_INVALIDE" });
  });
});
