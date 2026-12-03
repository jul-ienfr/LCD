import { describe, expect, it } from "vitest";
import { GererWebhook } from "@/application/use-cases/gerer-webhook";
import { WebhookRepositoryMemoire } from "../helpers/webhook-repository-memoire";

const tenantId = "t-hook0001";

function cas() {
  return new GererWebhook(new WebhookRepositoryMemoire());
}

const base = {
  tenantId,
  libelle: "Home Assistant",
  url: "https://ha.example.com/api/webhook/lcd",
  secret: "0123456789abcdef",
  events: ["reservation.created"],
};

describe("GererWebhook — validations complémentaires", () => {
  it("refuse un libellé trop court", async () => {
    await expect(
      cas().enregistrer({ ...base, libelle: "x" }),
    ).rejects.toMatchObject({ code: "WEBHOOK_INVALIDE" });
  });

  it("refuse un secret trop court", async () => {
    await expect(
      cas().enregistrer({ ...base, secret: "court" }),
    ).rejects.toMatchObject({ code: "WEBHOOK_INVALIDE" });
  });

  it("refuse un jeu d'événements vide ou entièrement inconnu", async () => {
    await expect(
      cas().enregistrer({ ...base, events: [] }),
    ).rejects.toMatchObject({ code: "WEBHOOK_INVALIDE" });
    await expect(
      cas().enregistrer({ ...base, events: ["evenement.inconnu"] }),
    ).rejects.toMatchObject({ code: "WEBHOOK_INVALIDE" });
  });

  it("déduplique les événements et écarte les inconnus", async () => {
    const webhook = await cas().enregistrer({
      ...base,
      events: [
        "reservation.created",
        "reservation.created",
        "evenement.inconnu",
        "paiement.created",
      ],
    });
    expect(webhook.events).toEqual([
      "reservation.created",
      "paiement.created",
    ]);
  });

  it("supprime un webhook", async () => {
    const repo = new WebhookRepositoryMemoire();
    const gerer = new GererWebhook(repo);
    const webhook = await gerer.enregistrer(base);
    await gerer.supprimer(tenantId, webhook.id);
    expect(repo.webhooks).toHaveLength(0);
  });
});
