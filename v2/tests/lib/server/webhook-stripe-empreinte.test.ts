import { describe, expect, it } from "vitest";
import { traiterEmpreinte } from "@/lib/server/webhook-stripe";
import { CautionRepositoryMemoire } from "../../helpers/caution-repository-memoire";

async function cautionAutorisee() {
  const repo = new CautionRepositoryMemoire();
  const { caution } = await repo.creer({
    tenantId: "t1",
    reservationId: "r1",
    montantCentimes: 50_000,
    mode: "empreinte",
  });
  await repo.enregistrerEmpreinte("t1", caution.id, {
    empreinteId: "cs_session_1",
    empreinteStatut: "requires_capture",
    expireLe: new Date(Date.now() + 30 * 86_400_000),
    modeAutorisation: "etendue",
  });
  return { repo, caution };
}

function evenement(
  cautionId: string,
  sousType: "autorisee" | "capturee" | "annulee",
  montantCentimes = 50_000,
) {
  return {
    type: "empreinte" as const,
    evenementId: `evt_${sousType}`,
    sousType,
    paymentIntentId: "pi_caution_1",
    montantCentimes,
    devise: "EUR" as const,
    metadata: { tenant_id: "t1", caution_id: cautionId },
  };
}

describe("webhook Stripe : caution par empreinte", () => {
  it("marque la caution reçue sur amount_capturable_updated", async () => {
    const { repo, caution } = await cautionAutorisee();

    const resultat = await traiterEmpreinte(evenement(caution.id, "autorisee"), {
      repo,
      audit: false,
    });

    expect(resultat.traite).toBe(true);
    const apres = await repo.trouverParId("t1", caution.id);
    expect(apres?.statut).toBe("recue");
    expect(apres?.empreinteId).toBe("pi_caution_1");
    expect(apres?.empreinteStatut).toBe("requires_capture");
  });

  it("marque la caution retenue sur payment_intent.succeeded", async () => {
    const { repo, caution } = await cautionAutorisee();
    await traiterEmpreinte(evenement(caution.id, "autorisee"), {
      repo,
      audit: false,
    });

    await traiterEmpreinte(evenement(caution.id, "capturee", 12_000), {
      repo,
      audit: false,
    });

    const apres = await repo.trouverParId("t1", caution.id);
    expect(apres?.statut).toBe("retenue");
    expect(apres?.montantCaptureCentimes).toBe(12_000);
    expect(apres?.montantRetenuCentimes).toBe(12_000);
    expect(apres?.captureLe).toBeInstanceOf(Date);
  });

  it("marque la caution restituée sur payment_intent.canceled", async () => {
    const { repo, caution } = await cautionAutorisee();
    await traiterEmpreinte(evenement(caution.id, "autorisee"), {
      repo,
      audit: false,
    });

    await traiterEmpreinte(evenement(caution.id, "annulee"), {
      repo,
      audit: false,
    });

    const apres = await repo.trouverParId("t1", caution.id);
    expect(apres?.statut).toBe("restituee");
    expect(apres?.empreinteStatut).toBe("canceled");
  });

  it("ignore un événement sans caution_id", async () => {
    const { repo } = await cautionAutorisee();
    const resultat = await traiterEmpreinte(
      {
        ...evenement("inutile", "capturee"),
        metadata: { tenant_id: "t1" },
      },
      { repo, audit: false },
    );

    expect(resultat.traite).toBe(false);
  });
});
