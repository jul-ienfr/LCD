import { describe, expect, it, vi } from "vitest";
import type { Paiement } from "@/application/ports/paiement";
import { GererCaution } from "@/application/use-cases/gerer-caution";
import { CautionRepositoryMemoire } from "../helpers/caution-repository-memoire";

function creerPaiement() {
  const creerEmpreinte = vi.fn().mockResolvedValue({
    id: "pi_caution_1",
    clientSecret: "secret",
    statut: "requires_capture",
  });
  const capturerEmpreinte = vi.fn().mockResolvedValue({
    id: "pi_caution_1",
    montantCentimes: 12_000,
    statut: "capture",
  });
  const annulerEmpreinte = vi.fn().mockResolvedValue({ statut: "canceled" });
  return {
    creerEmpreinte,
    capturerEmpreinte,
    annulerEmpreinte,
  } as unknown as Paiement & {
    creerEmpreinte: typeof creerEmpreinte;
    capturerEmpreinte: typeof capturerEmpreinte;
    annulerEmpreinte: typeof annulerEmpreinte;
  };
}

const BASE = {
  tenantId: "t1",
  reservationId: "r1",
  montantCentimes: 50_000,
};

describe("GererCaution", () => {
  it("prend une empreinte puis la marque reçue", async () => {
    const cautions = new CautionRepositoryMemoire();
    const paiement = creerPaiement();
    const cas = new GererCaution(cautions, paiement);

    const caution = await cas.prendreEmpreinte(BASE);

    expect(caution.statut).toBe("recue");
    expect(caution.mode).toBe("empreinte");
    expect(caution.empreinteId).toBe("pi_caution_1");
    expect(paiement.creerEmpreinte).toHaveBeenCalledWith(
      expect.objectContaining({ montantCentimes: 50_000, devise: "EUR" }),
    );
  });

  it("est idempotent sur une caution déjà autorisée", async () => {
    const cautions = new CautionRepositoryMemoire();
    const paiement = creerPaiement();
    const cas = new GererCaution(cautions, paiement);
    await cas.prendreEmpreinte(BASE);
    await cas.prendreEmpreinte(BASE);
    expect(paiement.creerEmpreinte).toHaveBeenCalledTimes(1);
  });

  it("capture le montant retenu", async () => {
    const cautions = new CautionRepositoryMemoire();
    const paiement = creerPaiement();
    const cas = new GererCaution(cautions, paiement);
    const caution = await cas.prendreEmpreinte(BASE);

    const apres = await cas.capturer({
      tenantId: "t1",
      cautionId: caution.id,
      montantRetenuCentimes: 12_000,
      motif: "Vitre cassée",
    });

    expect(apres.statut).toBe("retenue");
    expect(apres.montantRetenuCentimes).toBe(12_000);
    expect(apres.montantCaptureCentimes).toBe(12_000);
    expect(paiement.capturerEmpreinte).toHaveBeenCalledWith(
      "pi_caution_1",
      12_000,
    );
  });

  it("refuse une retenue supérieure à la caution", async () => {
    const cautions = new CautionRepositoryMemoire();
    const cas = new GererCaution(cautions, creerPaiement());
    const caution = await cas.prendreEmpreinte(BASE);
    await expect(
      cas.capturer({
        tenantId: "t1",
        cautionId: caution.id,
        montantRetenuCentimes: 50_001,
      }),
    ).rejects.toThrow("dépasse");
  });

  it("libère l'empreinte sans débit", async () => {
    const cautions = new CautionRepositoryMemoire();
    const paiement = creerPaiement();
    const cas = new GererCaution(cautions, paiement);
    const caution = await cas.prendreEmpreinte(BASE);

    const apres = await cas.liberer("t1", caution.id);

    expect(apres.statut).toBe("restituee");
    expect(paiement.annulerEmpreinte).toHaveBeenCalledWith("pi_caution_1");
  });

  it("refuse une caution sans empreinte active", async () => {
    const cautions = new CautionRepositoryMemoire();
    const cas = new GererCaution(cautions, creerPaiement());
    await expect(cas.liberer("t1", "inconnue")).rejects.toThrow("n'existe pas");
  });

  it("demande l'autorisation étendue et enregistre la validité", async () => {
    const cautions = new CautionRepositoryMemoire();
    const paiement = creerPaiement();
    const cas = new GererCaution(cautions, paiement);

    const { caution } = await cas.initierEmpreinte({
      ...BASE,
      autorisationEtendue: true,
    });

    expect(paiement.creerEmpreinte).toHaveBeenCalledWith(
      expect.objectContaining({ autorisationEtendue: true }),
    );
    expect(caution.modeAutorisation).toBe("etendue");
    expect(caution.expireLe).toBeInstanceOf(Date);
    expect(caution.expireLe!.getTime()).toBeGreaterThan(
      Date.now() + 29 * 24 * 60 * 60 * 1000,
    );
  });

  it("utilise la session Stripe hébergée quand elle est disponible", async () => {
    const cautions = new CautionRepositoryMemoire();
    const paiement = creerPaiement() as ReturnType<typeof creerPaiement> & {
      creerSessionEmpreinte: ReturnType<typeof vi.fn>;
    };
    paiement.creerSessionEmpreinte = vi.fn().mockResolvedValue({
      id: "cs_caution_1",
      url: "https://checkout.stripe.test/cs_caution_1",
    });
    const cas = new GererCaution(cautions, paiement);

    const { caution, url } = await cas.initierEmpreinte({
      ...BASE,
      successUrl: "https://lcd.test/hote/cautions?caution=ok",
      cancelUrl: "https://lcd.test/hote/cautions?caution=annulee",
    });

    expect(url).toBe("https://checkout.stripe.test/cs_caution_1");
    expect(caution.statut).toBe("attendue");
    expect(caution.empreinteId).toBe("cs_caution_1");
    expect(paiement.creerEmpreinte).not.toHaveBeenCalled();
  });

  it("renouvelle une empreinte existante", async () => {
    const cautions = new CautionRepositoryMemoire();
    const paiement = creerPaiement() as ReturnType<typeof creerPaiement> & {
      creerSessionEmpreinte: ReturnType<typeof vi.fn>;
    };
    paiement.creerSessionEmpreinte = vi
      .fn()
      .mockResolvedValueOnce({ id: "cs_1", url: "https://stripe.test/1" })
      .mockResolvedValueOnce({ id: "cs_2", url: "https://stripe.test/2" });
    const cas = new GererCaution(cautions, paiement);
    const input = {
      ...BASE,
      successUrl: "https://lcd.test/ok",
      cancelUrl: "https://lcd.test/annule",
    };

    await cas.initierEmpreinte(input);
    const { caution, url } = await cas.renouveler(input);

    expect(paiement.annulerEmpreinte).toHaveBeenCalledWith("cs_1");
    expect(caution.empreinteId).toBe("cs_2");
    expect(url).toBe("https://stripe.test/2");
  });

  it("enregistre la date de capture", async () => {
    const cautions = new CautionRepositoryMemoire();
    const cas = new GererCaution(cautions, creerPaiement());
    const caution = await cas.prendreEmpreinte(BASE);
    const apres = await cas.capturer({
      tenantId: "t1",
      cautionId: caution.id,
      montantRetenuCentimes: 12_000,
      motif: "Vitre cassée",
    });

    expect(apres.captureLe).toBeInstanceOf(Date);
  });
});
