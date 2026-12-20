import { describe, expect, it } from "vitest";
import { CreerFacture } from "@/application/use-cases/creer-facture";
import { EnregistrerPaiement } from "@/application/use-cases/enregistrer-paiement";
import type { FactureRepository } from "@/application/ports/facture-repository";
import type {
  PaiementRepository,
  ResultatPaiement,
} from "@/application/ports/paiement-repository";
import type { Facture } from "@/domain/facture";
import type { Paiement } from "@/domain/paiement";
import { FactureRepositoryMemoire } from "../helpers/facture-repository-memoire";
import { PaiementRepositoryMemoire } from "../helpers/paiement-repository-memoire";

const tenantId = "11111111-1111-4111-8111-111111111111";
const logementId = "22222222-2222-4222-8222-222222222222";

async function factureEmise(numero: string, prix = 12_000, quantite = 7) {
  const factures = new FactureRepositoryMemoire();
  const facture = await new CreerFacture(factures).executer({
    tenantId,
    logementId,
    numero,
    clientNom: "Client Paiement",
    dateEmission: "2026-11-20",
    tvaCentimes: 0,
    taxeSejourCentimes: 0,
    lignes: [
      { designation: "Séjour", quantite, prixUnitaireCentimes: prix },
    ],
  });
  await factures.changerStatut(tenantId, facture.id, "emise");
  return { factures, facture };
}

function paiementBidon(factureId: string): Paiement {
  const maintenant = new Date();
  return {
    id: "paiement-bidon",
    tenantId,
    factureId,
    reservationId: null,
    echeanceId: null,
    externalId: null,
    ref: "pay-bidon00",
    montantCentimes: 1_000,
    mode: "virement",
    datePaiement: "2026-11-22",
    reference: null,
    notes: null,
    createdAt: maintenant,
    updatedAt: maintenant,
  };
}

describe("EnregistrerPaiement — branches d'erreur", () => {
  it("refuse une référence invalide", async () => {
    const { factures, facture } = await factureEmise("FAC-2026-0201");
    await expect(
      new EnregistrerPaiement(new PaiementRepositoryMemoire(), factures).executer({
        tenantId,
        factureId: facture.id,
        ref: "abc",
        montantCentimes: 1_000,
        mode: "virement",
        datePaiement: "2026-11-22",
      }),
    ).rejects.toMatchObject({ code: "PAIEMENT_INVALIDE" });
  });

  it("refuse une facture introuvable", async () => {
    const factures = new FactureRepositoryMemoire();
    await expect(
      new EnregistrerPaiement(new PaiementRepositoryMemoire(), factures).executer({
        tenantId,
        factureId: "00000000-0000-4000-8000-000000000000",
        ref: "pay-00000010",
        montantCentimes: 1_000,
        mode: "virement",
        datePaiement: "2026-11-22",
      }),
    ).rejects.toMatchObject({ code: "PAIEMENT_INVALIDE" });
  });

  it("refuse une référence déjà rattachée à une autre facture", async () => {
    const factures = new FactureRepositoryMemoire();
    const facture = await new CreerFacture(factures).executer({
      tenantId,
      logementId,
      numero: "FAC-2026-0212",
      clientNom: "Client Paiement",
      dateEmission: "2026-11-20",
      tvaCentimes: 0,
      taxeSejourCentimes: 0,
      lignes: [{ designation: "Séjour", quantite: 1, prixUnitaireCentimes: 12_000 }],
    });
    const autre = await new CreerFacture(factures).executer({
      tenantId,
      logementId,
      numero: "FAC-2026-0213",
      clientNom: "Client Paiement",
      dateEmission: "2026-11-20",
      tvaCentimes: 0,
      taxeSejourCentimes: 0,
      lignes: [{ designation: "Séjour", quantite: 1, prixUnitaireCentimes: 12_000 }],
    });
    await factures.changerStatut(tenantId, autre.id, "emise");
    const paiements = new PaiementRepositoryMemoire();
    await paiements.creer({
      tenantId,
      factureId: facture.id,
      ref: "pay-00000011",
      montantCentimes: 1_000,
      mode: "virement",
      datePaiement: "2026-11-22",
    });

    await expect(
      new EnregistrerPaiement(paiements, factures).executer({
        tenantId,
        factureId: autre.id,
        ref: "pay-00000011",
        montantCentimes: 1_000,
        mode: "virement",
        datePaiement: "2026-11-22",
      }),
    ).rejects.toMatchObject({ code: "PAIEMENT_INVALIDE" });
  });

  it("refuse un montant, un mode et une date invalides", async () => {
    const { factures, facture } = await factureEmise("FAC-2026-0204");
    const uc = new EnregistrerPaiement(
      new PaiementRepositoryMemoire(),
      factures,
    );
    await expect(
      uc.executer({
        tenantId,
        factureId: facture.id,
        ref: "pay-00000012",
        montantCentimes: 0,
        mode: "virement",
        datePaiement: "2026-11-22",
      }),
    ).rejects.toMatchObject({ code: "PAIEMENT_INVALIDE" });
    await expect(
      uc.executer({
        tenantId,
        factureId: facture.id,
        ref: "pay-00000013",
        montantCentimes: 1_000,
        mode: "crypto" as never,
        datePaiement: "2026-11-22",
      }),
    ).rejects.toMatchObject({ code: "PAIEMENT_INVALIDE" });
    await expect(
      uc.executer({
        tenantId,
        factureId: facture.id,
        ref: "pay-00000014",
        montantCentimes: 1_000,
        mode: "virement",
        datePaiement: "22/11/2026",
      }),
    ).rejects.toMatchObject({ code: "PAIEMENT_INVALIDE" });
  });

  it("refuse une facture annulée puis une facture payée", async () => {
    const { factures, facture } = await factureEmise("FAC-2026-0205");
    const paiements = new PaiementRepositoryMemoire();
    await factures.changerStatut(tenantId, facture.id, "annulee");
    await expect(
      new EnregistrerPaiement(paiements, factures).executer({
        tenantId,
        factureId: facture.id,
        ref: "pay-00000015",
        montantCentimes: 1_000,
        mode: "virement",
        datePaiement: "2026-11-22",
      }),
    ).rejects.toMatchObject({ code: "PAIEMENT_INVALIDE" });

    const { factures: f2, facture: fac2 } = await factureEmise("FAC-2026-0206");
    await f2.changerStatut(tenantId, fac2.id, "payee");
    await expect(
      new EnregistrerPaiement(paiements, f2).executer({
        tenantId,
        factureId: fac2.id,
        ref: "pay-00000016",
        montantCentimes: 1_000,
        mode: "virement",
        datePaiement: "2026-11-22",
      }),
    ).rejects.toMatchObject({ code: "PAIEMENT_INVALIDE" });
  });
});

describe("EnregistrerPaiement — branches défensives", () => {
  it("ne réécrit rien quand le dépôt indique un doublon non créé", async () => {
    const { factures, facture } = await factureEmise("FAC-2026-0207");
    const base = new PaiementRepositoryMemoire();
    const paiements: PaiementRepository = {
      creer: async (): Promise<ResultatPaiement> => ({
        paiement: paiementBidon(facture.id),
        cree: false,
      }),
      trouverParRef: (t, ref) => base.trouverParRef(t, ref),
      trouverParId: (t, id) => base.trouverParId(t, id),
      listerRemboursements: (t, id) => base.listerRemboursements(t, id),
      listerParFacture: (t, id) => base.listerParFacture(t, id),
      listerParReservation: (t, id) => base.listerParReservation(t, id),
      listerParMois: (t, d, f) => base.listerParMois(t, d, f),
    };

    const resultat = await new EnregistrerPaiement(paiements, factures).executer({
      tenantId,
      factureId: facture.id,
      ref: "pay-00000017",
      montantCentimes: 1_000,
      mode: "virement",
      datePaiement: "2026-11-22",
    });

    expect(resultat.cree).toBe(false);
    expect(resultat.facture.statut).toBe("emise");
  });

  it("conserve la facture quand le changement de statut échoue", async () => {
    const { factures, facture } = await factureEmise("FAC-2026-0208");
    const facturesKo: FactureRepository = {
      creer: (data) => factures.creer(data),
      listerParMois: (t, d, f) => factures.listerParMois(t, d, f),
      listerAEcheance: (t, j) => factures.listerAEcheance(t, j),
      trouver: (t, id) => factures.trouver(t, id),
      changerStatut: async (): Promise<Facture | null> => null,
    };

    const resultat = await new EnregistrerPaiement(
      new PaiementRepositoryMemoire(),
      facturesKo,
    ).executer({
      tenantId,
      factureId: facture.id,
      ref: "pay-00000018",
      montantCentimes: 84_000,
      mode: "virement",
      datePaiement: "2026-11-22",
    });

    expect(resultat.resteCentimes).toBe(0);
    expect(resultat.facture.statut).toBe("emise");
  });

  it("refuse un mode inconnu et un montant crypto incohérent", async () => {
    const { factures, facture } = await factureEmise("FAC-2026-0209");
    const uc = new EnregistrerPaiement(
      new PaiementRepositoryMemoire(),
      factures,
    );
    await expect(
      uc.executer({
        tenantId,
        factureId: facture.id,
        ref: "pay-00000019",
        montantCentimes: 1_000,
        mode: "inconnu" as never,
        datePaiement: "2026-11-22",
      }),
    ).rejects.toMatchObject({ code: "PAIEMENT_INVALIDE" });

    await expect(
      uc.executer({
        tenantId,
        factureId: facture.id,
        ref: "pay-00000020",
        montantCentimes: 1_000,
        mode: "crypto",
        crypto: {
          fournisseur: "btcpay",
          actif: "BTC",
          reseau: "bitcoin",
          montantCrypto: "0.001",
          tauxEur: "30000",
          dateTaux: "2026-12-10",
          sourceTaux: "btcpay",
          txid: "tx-1",
          adresse: null,
          confirmations: 1,
          statut: "confirme",
          fraisReseauCentimes: 0,
        },
        datePaiement: "2026-11-22",
      }),
    ).rejects.toThrow(/montant crypto/);
  });
});
