import { describe, expect, it } from "vitest";
import { DeclarerIncident } from "@/application/use-cases/declarer-incident";
import type { IncidentRepository } from "@/application/ports/incident-repository";
import type { ReservationRepository } from "@/application/ports/reservation-repository";

/**
 * Déclaration d'incident — cas limites (couverture 100 %, FR-030) : référence
 * invalide refusée avant toute lecture.
 */

describe("DeclarerIncident — cas limites", () => {
  it("refuse une référence d'incident invalide", async () => {
    const uc = new DeclarerIncident(
      {} as unknown as IncidentRepository,
      {} as unknown as ReservationRepository,
    );

    await expect(
      uc.executer({
        tenantId: "t1",
        logementId: "l1",
        reservationId: "r1",
        ref: "abc",
        message: "Message valide pour l'incident.",
      }),
    ).rejects.toMatchObject({ code: "INCIDENT_INVALIDE" });
  });
});
