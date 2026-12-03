import { describe, expect, it } from "vitest";
import { GererWebhook } from "@/application/use-cases/gerer-webhook";
import { LivrerWebhooks } from "@/application/use-cases/livrer-webhooks";
import { PlanifierWebhook } from "@/application/use-cases/planifier-webhook";
import {
  WebhookRepositoryMemoire,
  WebhookSenderMemoire,
} from "../helpers/webhook-repository-memoire";

const tenantId = "11111111-1111-4111-8111-111111111111";

async function contexte() {
  const repo = new WebhookRepositoryMemoire();
  const sender = new WebhookSenderMemoire();
  const webhook = await new GererWebhook(repo).enregistrer({
    tenantId,
    libelle: "Home Assistant",
    url: "https://ha.example.com/api/webhook/lcd",
    secret: "0123456789abcdef",
    events: ["reservation.created"],
  });
  await new PlanifierWebhook(repo).executer({
    tenantId,
    eventType: "reservation.created",
    data: { ref: "resa-1" },
  });
  return { repo, sender, webhook };
}

describe("LivrerWebhooks — bords", () => {
  it("marque un échec quand le webhook a été supprimé", async () => {
    const { repo, sender, webhook } = await contexte();
    const livraison = repo.livraisons[0]!;
    // Le webhook disparaît entre la planification et la livraison.
    repo.webhooks.splice(
      repo.webhooks.findIndex((w) => w.id === webhook.id),
      1,
    );

    const resultat = await new LivrerWebhooks(repo, sender).executer();

    expect(resultat.echecs).toBe(1);
    expect(resultat.succes).toBe(0);
    expect(repo.livraisons[0]?.statut).toBe("failed");
    expect(repo.livraisons[0]?.tentatives).toBe(1);
    expect(repo.livraisons[0]?.dernierMessage).toBe(
      "Webhook supprimé ou inactif.",
    );
    expect(sender.envois).toHaveLength(0);
  });

  it("marque un échec quand le webhook est inactif", async () => {
    const { repo, sender } = await contexte();
    repo.webhooks[0]!.actif = false;

    const resultat = await new LivrerWebhooks(repo, sender).executer();

    expect(resultat.echecs).toBe(1);
    expect(repo.livraisons[0]?.statut).toBe("failed");
    expect(sender.envois).toHaveLength(0);
  });

  it("retombe sur le délai maximal quand la tentative sort de la table", async () => {
    const { repo, sender } = await contexte();
    const livraison = repo.livraisons[0]!;
    // Compteur corrompu (négatif) : l'index est hors table, le repli s'applique.
    repo.preparerTentatives(livraison.id, -2);
    sender.resultat = { ok: false, status: 500, message: "Erreur" };

    const resultat = await new LivrerWebhooks(repo, sender).executer();

    expect(resultat.reessais).toBe(1);
    expect(repo.livraisons[0]?.statut).toBe("pending");
    expect(repo.livraisons[0]?.tentatives).toBe(-1);
    // 60 minutes de repli : l'échéance est repoussée bien au-delà de 15 min.
    expect(repo.livraisons[0]!.prochaineTentative.getTime()).toBeGreaterThan(
      Date.now() + 55 * 60_000,
    );
  });
});
