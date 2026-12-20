import { describe, expect, it, vi } from "vitest";
import { RembourserPaiement } from "@/application/use-cases/rembourser-paiement";
import type { Paiement as PortPaiement } from "@/application/ports/paiement";
import { ErreurMetier } from "@/domain/erreurs";
import type { Paiement } from "@/domain/paiement";
import { PaiementRepositoryMemoire } from "../helpers/paiement-repository-memoire";

const TENANT = "tenant-1";

async function payer(
  repo: PaiementRepositoryMemoire,
  overrides: Partial<{
    montant: number;
    mode: Paiement["mode"];
    externalId: string | null;
    crypto: boolean;
  }> = {},
): Promise<Paiement> {
  const { paiement } = await repo.creer({
    tenantId: TENANT,
    factureId: "facture-1",
    ref: "PAY-ORIGINE-1",
    montantCentimes: overrides.montant ?? 50_000,
    mode: overrides.mode ?? "cb",
    fournisseur: overrides.mode === "crypto" ? "btcpay" : "stripe",
    externalId: overrides.externalId ?? null,
    crypto: overrides.crypto
      ? {
          fournisseur: "btcpay",
          actif: "BTC",
          reseau: "bitcoin",
          montantCrypto: "0.0005",
          tauxEur: "100000",
          dateTaux: "2026-12-05",
          sourceTaux: "btcpay",
          txid: "tx-1",
          adresse: null,
          confirmations: 2,
          statut: "confirme",
          fraisReseauCentimes: 0,
        }
      : null,
    datePaiement: "2026-12-01",
  });
  return paiement;
}

function portRemboursement(
  statut: "rembourse" | "en_attente" | "echec" = "rembourse",
): Pick<PortPaiement, "rembourser"> {
  return {
    rembourser: vi.fn(async (_id: string, montant?: number) => ({
      id: "re_123",
      montantCentimes: montant ?? 0,
      statut,
    })),
  } as unknown as Pick<PortPaiement, "rembourser">;
}

describe("RembourserPaiement", () => {
  it("enregistre un remboursement partiel rattaché au paiement", async () => {
    const repo = new PaiementRepositoryMemoire();
    const paiement = await payer(repo);
    const useCase = new RembourserPaiement(repo);

    const resultat = await useCase.executer({
      tenantId: TENANT,
      paiementId: paiement.id,
      montantCentimes: 12_000,
      ref: "remb-0001",
      motif: "Geste commercial",
    });

    expect(resultat.dejaRembourse).toBe(false);
    expect(resultat.remboursement.type).toBe("remboursement");
    expect(resultat.remboursement.rembourseDe).toBe(paiement.id);
    expect(resultat.remboursement.montantCentimes).toBe(12_000);
    expect(resultat.remboursement.motif).toBe("Geste commercial");
    expect(resultat.remboursableRestantCentimes).toBe(38_000);
  });

  it("refuse un remboursement supérieur au restant remboursable", async () => {
    const repo = new PaiementRepositoryMemoire();
    const paiement = await payer(repo);
    const useCase = new RembourserPaiement(repo);

    await useCase.executer({
      tenantId: TENANT,
      paiementId: paiement.id,
      montantCentimes: 40_000,
      ref: "remb-0001",
      motif: "Premier remboursement",
    });

    await expect(
      useCase.executer({
        tenantId: TENANT,
        paiementId: paiement.id,
        montantCentimes: 20_000,
        ref: "remb-0002",
        motif: "Trop",
      }),
    ).rejects.toThrow(/dépasse le montant remboursable/);
  });

  it("est idempotent sur la même référence", async () => {
    const repo = new PaiementRepositoryMemoire();
    const paiement = await payer(repo);
    const useCase = new RembourserPaiement(repo);
    const input = {
      tenantId: TENANT,
      paiementId: paiement.id,
      montantCentimes: 10_000,
      ref: "remb-0001",
      motif: "Doublon",
    };

    await useCase.executer(input);
    const second = await useCase.executer(input);

    expect(second.dejaRembourse).toBe(true);
    const tous = await repo.listerParFacture(TENANT, "facture-1");
    expect(tous.filter((p) => p.type === "remboursement")).toHaveLength(1);
  });

  it("refuse le remboursement automatique d'un paiement crypto", async () => {
    const repo = new PaiementRepositoryMemoire();
    const paiement = await payer(repo, { mode: "crypto", crypto: true });
    const useCase = new RembourserPaiement(repo);

    await expect(
      useCase.executer({
        tenantId: TENANT,
        paiementId: paiement.id,
        montantCentimes: 10_000,
        ref: "remb-0001",
        motif: "Crypto",
      }),
    ).rejects.toBeInstanceOf(ErreurMetier);
  });

  it("appelle Stripe et conserve l'identifiant du remboursement", async () => {
    const repo = new PaiementRepositoryMemoire();
    const paiement = await payer(repo, { externalId: "pi_123" });
    const port = portRemboursement();
    const useCase = new RembourserPaiement(repo, port as PortPaiement);

    const resultat = await useCase.executer({
      tenantId: TENANT,
      paiementId: paiement.id,
      montantCentimes: 5_000,
      ref: "remb-0001",
      motif: "Annulation partielle",
    });

    expect(port.rembourser).toHaveBeenCalledWith("pi_123", 5_000);
    expect(resultat.remboursement.externalId).toBe("re_123");
  });

  it("échoue si le prestataire refuse le remboursement", async () => {
    const repo = new PaiementRepositoryMemoire();
    const paiement = await payer(repo, { externalId: "pi_123" });
    const port = portRemboursement("echec");
    const useCase = new RembourserPaiement(repo, port as PortPaiement);

    await expect(
      useCase.executer({
        tenantId: TENANT,
        paiementId: paiement.id,
        montantCentimes: 5_000,
        ref: "remb-0001",
        motif: "Refus",
      }),
    ).rejects.toThrow(/refusé/);
  });

  it("refuse de rembourser un remboursement", async () => {
    const repo = new PaiementRepositoryMemoire();
    const paiement = await payer(repo);
    const useCase = new RembourserPaiement(repo);
    const { remboursement } = await useCase.executer({
      tenantId: TENANT,
      paiementId: paiement.id,
      montantCentimes: 5_000,
      ref: "remb-0001",
      motif: "Premier",
    });

    await expect(
      useCase.executer({
        tenantId: TENANT,
        paiementId: remboursement.id,
        montantCentimes: 1_000,
        ref: "remb-0002",
        motif: "Impossible",
      }),
    ).rejects.toThrow(/ne peut pas être remboursé/);
  });

  it("refuse les entrées invalides et un paiement inconnu", async () => {
    const repo = new PaiementRepositoryMemoire();
    const paiement = await payer(repo);
    const useCase = new RembourserPaiement(repo);
    const base = {
      tenantId: TENANT,
      paiementId: paiement.id,
      montantCentimes: 1_000,
      ref: "remb-0003",
      motif: "Test",
    };
    await expect(
      useCase.executer({ ...base, montantCentimes: 0 }),
    ).rejects.toMatchObject({ code: "PAIEMENT_INVALIDE" });
    await expect(
      useCase.executer({ ...base, ref: "!!" }),
    ).rejects.toMatchObject({ code: "PAIEMENT_INVALIDE" });
    await expect(
      useCase.executer({ ...base, motif: "x" }),
    ).rejects.toMatchObject({ code: "PAIEMENT_INVALIDE" });
    await expect(
      useCase.executer({ ...base, paiementId: "inconnu" }),
    ).rejects.toThrow(/n'existe pas/);
  });

  it("laisse l'identifiant externe vide quand le prestataire n'en renvoie pas", async () => {
    const repo = new PaiementRepositoryMemoire();
    const paiement = await payer(repo, { externalId: "pi_123" });
    const port = {
      rembourser: async () => ({ id: "", montantCentimes: 1_000, statut: "rembourse" as const }),
    } as unknown as PortPaiement;
    const resultat = await new RembourserPaiement(repo, port).executer({
      tenantId: TENANT,
      paiementId: paiement.id,
      montantCentimes: 1_000,
      ref: "remb-0004",
      motif: "Sans identifiant",
    });
    expect(resultat.remboursement.externalId).toBeNull();
  });
});

describe("remboursement sans identifiant externe", () => {
  it("n'appelle pas le prestataire sans identifiant", async () => {
    const repo = new PaiementRepositoryMemoire();
    const paiement = await payer(repo, { externalId: null });
    const port = portRemboursement();
    const resultat = await new RembourserPaiement(repo, port as PortPaiement).executer({
      tenantId: TENANT,
      paiementId: paiement.id,
      montantCentimes: 1_000,
      ref: "remb-0005",
      motif: "Sans identifiant externe",
    });
    expect(resultat.remboursement.externalId).toBeNull();
    expect(port.rembourser).not.toHaveBeenCalled();
  });
});

describe("remboursement sans identifiant après création", () => {
  it("ignore le prestataire quand l'identifiant a disparu", async () => {
    const repo = new PaiementRepositoryMemoire();
    const paiement = await payer(repo, { externalId: "pi_123" });
    paiement.externalId = null;
    const port = portRemboursement();
    const resultat = await new RembourserPaiement(repo, port as PortPaiement).executer({
      tenantId: TENANT,
      paiementId: paiement.id,
      montantCentimes: 1_000,
      ref: "remb-0006",
      motif: "Identifiant perdu",
    });
    expect(resultat.remboursement.externalId).toBeNull();
    expect(port.rembourser).not.toHaveBeenCalled();
  });
});

describe("remboursement d'un paiement Stripe", () => {
  it("appelle le prestataire pour un mode stripe", async () => {
    const repo = new PaiementRepositoryMemoire();
    const paiement = await payer(repo, { mode: "stripe", externalId: "pi_stripe" });
    const port = portRemboursement();
    const resultat = await new RembourserPaiement(repo, port as PortPaiement).executer({
      tenantId: TENANT,
      paiementId: paiement.id,
      montantCentimes: 1_000,
      ref: "remb-0007",
      motif: "Paiement Stripe",
    });
    expect(port.rembourser).toHaveBeenCalledWith("pi_stripe", 1_000);
    expect(resultat.remboursement.externalId).toBe("re_123");
  });
});
