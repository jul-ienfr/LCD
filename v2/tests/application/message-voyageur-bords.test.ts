import { describe, expect, it } from "vitest";
import { PreparerMessageVoyageur } from "@/application/use-cases/message-voyageur";
import type { MessagesVoyageurRepository } from "@/application/ports/messages-voyageur-repository";
import type { LogementRepository } from "@/application/ports/logement-repository";

/**
 * Messages voyageurs — cas limites (couverture 100 %, FR-030) : référence
 * invalide refusée avant toute lecture.
 */

describe("PreparerMessageVoyageur — cas limites", () => {
  it("refuse une référence invalide", async () => {
    const uc = new PreparerMessageVoyageur(
      {} as unknown as MessagesVoyageurRepository,
      {} as unknown as LogementRepository,
    );

    await expect(
      uc.executer({
        tenantId: "t1",
        logementId: "l1",
        ref: "abc",
        canal: "email",
        type: "j1",
        contenu: "Votre séjour approche, le logement sera prêt à 15 h.",
      }),
    ).rejects.toMatchObject({ code: "MESSAGE_INVALIDE" });
  });
});
