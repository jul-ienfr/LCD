import { describe, expect, it } from "vitest";
import { PlanifierWebhook } from "@/application/use-cases/planifier-webhook";
import { WebhookRepositoryMemoire } from "../helpers/webhook-repository-memoire";

/**
 * Planification de webhook — cas limites (couverture 100 %, FR-030) : type
 * d'événement inconnu refusé.
 */

describe("PlanifierWebhook — cas limites", () => {
  it("refuse un type d'événement inconnu", async () => {
    const repo = new WebhookRepositoryMemoire();
    await expect(
      new PlanifierWebhook(repo).executer({
        tenantId: "11111111-1111-4111-8111-111111111111",
        eventType: "evenement.inconnu",
        data: {},
      }),
    ).rejects.toMatchObject({ code: "WEBHOOK_INVALIDE" });
  });
});
