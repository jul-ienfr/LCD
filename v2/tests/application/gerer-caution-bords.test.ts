import { describe, expect, it, vi } from "vitest";
import type { Paiement } from "@/application/ports/paiement";
import { GererCaution } from "@/application/use-cases/gerer-caution";
import { CautionRepositoryMemoire } from "../helpers/caution-repository-memoire";

/**
 * Caution par empreinte — refus et modes non disponibles (couverture 100 %,
 * FR-030).
 */

function paiementComplet() {
  return {
    creerEmpreinte: vi.fn().mockResolvedValue({
      id: "pi_1",
      clientSecret: "secret",
      statut: "requires_capture",
    }),
    capturerEmpreinte: vi.fn().mockResolvedValue({
      id: "pi_1",
      montantCentimes: 12_000,
      statut: "capture",
    }),
    annulerEmpreinte: vi.fn().mockResolvedValue({ statut: "canceled" }),
  } as unknown as Paiement;
}

const BASE = { tenantId: "t1", reservationId: "r1", montantCentimes: 50_000 };

describe("GererCaution — refus", () => {
  it("refuse un montant de caution invalide", async () => {
    const cas = new GererCaution(new CautionRepositoryMemoire(), paiementComplet());
    await expect(
      cas.prendreEmpreinte({ ...BASE, montantCentimes: 0 }),
    ).rejects.toThrow("montant de la caution est invalide");
  });

  it("refuse quand l'empreinte n'est pas disponible", async () => {
    const paiement = { } as unknown as Paiement;
    const cas = new GererCaution(new CautionRepositoryMemoire(), paiement);
    await expect(cas.prendreEmpreinte(BASE)).rejects.toThrow(
      "empreinte bancaire n'est pas disponible",
    );
  });

  it("refuse la capture quand la capture n'est pas disponible", async () => {
    const cautions = new CautionRepositoryMemoire();
    const cas = new GererCaution(cautions, paiementComplet());
    const caution = await cas.prendreEmpreinte(BASE);
    const sansCapture = new GererCaution(
      cautions,
      { creerEmpreinte: vi.fn() } as unknown as Paiement,
    );
    await expect(
      sansCapture.capturer({
        tenantId: "t1",
        cautionId: caution.id,
        montantRetenuCentimes: 1_000,
      }),
    ).rejects.toThrow("capture d'empreinte n'est pas disponible");
  });

  it("refuse une caution inexistante", async () => {
    const cas = new GererCaution(new CautionRepositoryMemoire(), paiementComplet());
    await expect(
      cas.capturer({
        tenantId: "t1",
        cautionId: "inconnue",
        montantRetenuCentimes: 0,
      }),
    ).rejects.toThrow("n'existe pas");
  });

  it("refuse une caution sans empreinte active", async () => {
    const cautions = new CautionRepositoryMemoire();
    const cas = new GererCaution(cautions, paiementComplet());
    const caution = await cas.prendreEmpreinte(BASE);
    // Statut modifié : l'empreinte n'est plus active.
    await cautions.changerStatut("t1", caution.id, { statut: "restituee" });
    await expect(
      cas.liberer("t1", caution.id),
    ).rejects.toThrow("Aucune empreinte active");
  });

  it("capture sans retenue : restitue la caution", async () => {
    const cautions = new CautionRepositoryMemoire();
    const cas = new GererCaution(cautions, paiementComplet());
    const caution = await cas.prendreEmpreinte(BASE);
    const capturee = await cas.capturer({
      tenantId: "t1",
      cautionId: caution.id,
      montantRetenuCentimes: 0,
    });
    expect(capturee.statut).toBe("restituee");
  });

  it("libère une caution quand l'annulation d'empreinte n'est pas fournie", async () => {
    const cautions = new CautionRepositoryMemoire();
    const cas = new GererCaution(cautions, paiementComplet());
    const caution = await cas.prendreEmpreinte(BASE);
    const sansAnnulation = new GererCaution(
      cautions,
      { creerEmpreinte: vi.fn(), capturerEmpreinte: vi.fn() } as unknown as Paiement,
    );
    const liberee = await sansAnnulation.liberer("t1", caution.id);
    expect(liberee.statut).toBe("restituee");
  });

  it("signale une caution introuvable pendant l'enregistrement de l'empreinte", async () => {
    const cautions = new CautionRepositoryMemoire();
    const perdant = new GererCaution(
      {
        ...cautions,
        creer: cautions.creer.bind(cautions),
        enregistrerEmpreinte: async () => null,
      } as never,
      paiementComplet(),
    );
    await expect(perdant.prendreEmpreinte(BASE)).rejects.toThrow(
      "Caution introuvable",
    );
  });

  it("retombe sur la caution enregistrée quand le changement de statut ne renvoie rien", async () => {
    const cautions = new CautionRepositoryMemoire();
    const perdantStatut = new GererCaution(
      {
        ...cautions,
        creer: cautions.creer.bind(cautions),
        enregistrerEmpreinte: cautions.enregistrerEmpreinte.bind(cautions),
        changerStatut: async () => null,
      } as never,
      paiementComplet(),
    );
    const caution = await perdantStatut.prendreEmpreinte(BASE);
    expect(caution.empreinteId).toBe("pi_1");
  });

  it("retombe sur la caution quand la capture ne renvoie pas de statut", async () => {
    const cautions = new CautionRepositoryMemoire();
    const cas = new GererCaution(cautions, paiementComplet());
    const caution = await cas.prendreEmpreinte(BASE);
    const sansStatut = new GererCaution(
      {
        ...cautions,
        trouverParId: cautions.trouverParId.bind(cautions),
        enregistrerCapture: cautions.enregistrerCapture.bind(cautions),
        changerStatut: async () => null,
      } as never,
      paiementComplet(),
    );
    const capturee = await sansStatut.capturer({
      tenantId: "t1",
      cautionId: caution.id,
      montantRetenuCentimes: 1_000,
    });
    expect(capturee.id).toBe(caution.id);
  });

  it("retombe sur la caution quand la libération ne renvoie pas de statut", async () => {
    const cautions = new CautionRepositoryMemoire();
    const cas = new GererCaution(cautions, paiementComplet());
    const caution = await cas.prendreEmpreinte(BASE);
    const sansStatut = new GererCaution(
      {
        ...cautions,
        trouverParId: cautions.trouverParId.bind(cautions),
        enregistrerCapture: cautions.enregistrerCapture.bind(cautions),
        changerStatut: async () => null,
      } as never,
      paiementComplet(),
    );
    const liberee = await sansStatut.liberer("t1", caution.id);
    expect(liberee.id).toBe(caution.id);
  });

  it("signale une caution introuvable sur la session hébergée", async () => {
    const cautions = new CautionRepositoryMemoire();
    cautions.enregistrerEmpreinte = async () => null;
    const paiement = {
      creerSessionEmpreinte: vi.fn().mockResolvedValue({
        id: "pi_1",
        url: "https://paiement.test/pi_1",
      }),
    } as unknown as Paiement;
    await expect(
      new GererCaution(cautions, paiement).prendreEmpreinte({
        ...BASE,
        successUrl: "https://lcd.test/ok",
        cancelUrl: "https://lcd.test/ko",
      }),
    ).rejects.toThrow("Caution introuvable");
  });

  it("refuse une session hébergée sans capture directe possible", async () => {
    const paiement = {
      creerSessionEmpreinte: vi.fn(),
    } as unknown as Paiement;
    await expect(
      new GererCaution(new CautionRepositoryMemoire(), paiement).prendreEmpreinte(BASE),
    ).rejects.toThrow("empreinte bancaire n'est pas disponible");
  });

  it("renouvelle sans annulation quand le prestataire ne le permet pas", async () => {
    const cautions = new CautionRepositoryMemoire();
    await new GererCaution(cautions, paiementComplet()).prendreEmpreinte(BASE);
    const paiement = {
      creerEmpreinte: vi.fn().mockResolvedValue({
        id: "pi_2",
        clientSecret: "secret",
        statut: "requires_capture",
      }),
    } as unknown as Paiement;
    const resultat = await new GererCaution(cautions, paiement).renouveler(BASE);
    expect(resultat.caution.empreinteId).toBe("pi_2");
  });
});