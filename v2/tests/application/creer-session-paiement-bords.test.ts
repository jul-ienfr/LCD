import { describe, expect, it } from "vitest";
import { CreerFacture } from "@/application/use-cases/creer-facture";
import { CreerSessionPaiement } from "@/application/use-cases/creer-session-paiement";
import { FactureRepositoryMemoire } from "../helpers/facture-repository-memoire";
import { INCONNU, LOGEMENT, TENANT } from "../helpers/identifiants-bords";
import { PaiementPortMemoire } from "../helpers/paiement-port-memoire";
import { PaiementRepositoryMemoire } from "../helpers/paiement-repository-memoire";

const tenantId = TENANT;
const logementId = LOGEMENT;

const urls = {
  successUrl: "https://lcd.test/facture/token?paiement=ok",
  cancelUrl: "https://lcd.test/facture/token?paiement=annule",
};

async function factureEmise(numero: string) {
  const factures = new FactureRepositoryMemoire();
  const facture = await new CreerFacture(factures).executer({
    tenantId,
    logementId,
    numero,
    clientNom: "Client Stripe",
    dateEmission: "2026-11-20",
    tvaCentimes: 0,
    taxeSejourCentimes: 0,
    lignes: [
      { designation: "Séjour", quantite: 1, prixUnitaireCentimes: 10_000 },
    ],
  });
  await factures.changerStatut(tenantId, facture.id, "emise");
  return { factures, facture };
}

describe("CreerSessionPaiement — bords", () => {
  it("refuse une facture introuvable", async () => {
    await expect(
      new CreerSessionPaiement(
        new FactureRepositoryMemoire(),
        new PaiementRepositoryMemoire(),
        new PaiementPortMemoire(),
      ).executer({
        tenantId,
        factureId: INCONNU,
        ...urls,
      }),
    ).rejects.toMatchObject({ code: "PAIEMENT_INVALIDE" });
  });

  it("refuse une facture déjà soldée", async () => {
    const { factures, facture } = await factureEmise("FAC-2026-0501");
    const paiements = new PaiementRepositoryMemoire();
    await paiements.creer({
      tenantId,
      factureId: facture.id,
      ref: "PAY-SOLDE-1",
      montantCentimes: 10_000,
      mode: "cb",
      datePaiement: "2026-11-21",
    });
    await expect(
      new CreerSessionPaiement(
        factures,
        paiements,
        new PaiementPortMemoire(),
      ).executer({
        tenantId,
        factureId: facture.id,
        ...urls,
      }),
    ).rejects.toMatchObject({ code: "PAIEMENT_INVALIDE" });
  });

  it("refuse un montant nul", async () => {
    const { factures, facture } = await factureEmise("FAC-2026-0502");
    await expect(
      new CreerSessionPaiement(
        factures,
        new PaiementRepositoryMemoire(),
        new PaiementPortMemoire(),
      ).executer({
        tenantId,
        factureId: facture.id,
        montantCentimes: 0,
        ...urls,
      }),
    ).rejects.toMatchObject({ code: "PAIEMENT_INVALIDE" });
  });

  it("crée une session pour le reste restant après un acompte", async () => {
    const { factures, facture } = await factureEmise("FAC-2026-0503");
    const paiements = new PaiementRepositoryMemoire();
    await paiements.creer({
      tenantId,
      factureId: facture.id,
      ref: "PAY-ACOMPTE-1",
      montantCentimes: 4_000,
      mode: "cb",
      datePaiement: "2026-11-21",
    });

    const resultat = await new CreerSessionPaiement(
      factures,
      paiements,
      new PaiementPortMemoire(),
    ).executer({
      tenantId,
      factureId: facture.id,
      ...urls,
    });
    expect(resultat.montantCentimes).toBe(6_000);
  });
});