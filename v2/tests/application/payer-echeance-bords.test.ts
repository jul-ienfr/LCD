import { describe, expect, it, vi } from "vitest";
import {
  PayerEcheance,
  type PayerEcheanceInput,
} from "@/application/use-cases/payer-echeance";
import type {
  EcheancePaiement,
  EcheancesPaiementRepository,
} from "@/application/ports/echeances-paiement-repository";
import type { PaiementRepository } from "@/application/ports/paiement-repository";
import type { Paiement } from "@/domain/paiement";

/**
 * Paiement d'échéance — cas limites (couverture 100 %, FR-030) : référence
 * hors bornes et tous les champs optionnels fournis.
 */

const ECHEANCE: EcheancePaiement = {
  id: "e1",
  tenantId: "t1",
  reservationId: "r1",
  type: "acompte",
  montantCentimes: 30_000,
  exigibleLe: "2026-11-06",
  statut: "a_payer",
  paiementId: null,
};

const PAIEMENT: Paiement = {
  id: "p1",
  tenantId: "t1",
  factureId: null,
  reservationId: "r1",
  echeanceId: "e1",
  externalId: "ext-1",
  ref: "ECH-ACOMPTE-1",
  montantCentimes: 30_000,
  mode: "virement",
  datePaiement: "2026-11-07",
  reference: "REF-1",
  notes: "Paiement reçu",
  createdAt: new Date(),
  updatedAt: new Date(),
};

function creerCas(echeance: EcheancePaiement | null = ECHEANCE) {
  const echeances = {
    trouverParId: vi.fn().mockResolvedValue(echeance),
    marquerPaye: vi.fn().mockResolvedValue(undefined),
    creerPlusieurs: vi.fn(),
    listerParReservation: vi.fn(),
  } as unknown as EcheancesPaiementRepository;
  const paiements = {
    creer: vi.fn().mockResolvedValue({ paiement: PAIEMENT, cree: true }),
    trouverParRef: vi.fn(),
    listerParFacture: vi.fn(),
    listerParMois: vi.fn(),
  } as unknown as PaiementRepository;
  return { cas: new PayerEcheance(echeances, paiements), paiements };
}

const BASE: PayerEcheanceInput = {
  tenantId: "t1",
  echeanceId: "e1",
  ref: "ECH-ACOMPTE-1",
};

describe("PayerEcheance — cas limites", () => {
  it("utilise la date du jour quand aucune date de paiement n'est fournie", async () => {
    const { cas, paiements } = creerCas();
    const aujourdhui = new Date().toISOString().slice(0, 10);

    await cas.executer({ ...BASE });

    expect(paiements.creer).toHaveBeenCalledWith(
      expect.objectContaining({ datePaiement: aujourdhui }),
    );
  });

  it("refuse une référence de paiement trop courte", async () => {
    const { cas } = creerCas();
    await expect(cas.executer({ ...BASE, ref: "abc" })).rejects.toMatchObject({
      code: "PAIEMENT_INVALIDE",
    });
  });

  it("transmet tous les champs optionnels fournis", async () => {
    const { cas, paiements } = creerCas();
    const resultat = await cas.executer({
      ...BASE,
      montantCentimes: 30_000,
      mode: "virement",
      datePaiement: "2026-11-07",
      reference: "REF-1",
      externalId: "ext-1",
      notes: "Paiement reçu",
    });

    expect(resultat.paiement?.mode).toBe("virement");
    expect(paiements.creer).toHaveBeenCalledWith(
      expect.objectContaining({
        externalId: "ext-1",
        mode: "virement",
        datePaiement: "2026-11-07",
        reference: "REF-1",
        notes: "Paiement reçu",
      }),
    );
  });
});
