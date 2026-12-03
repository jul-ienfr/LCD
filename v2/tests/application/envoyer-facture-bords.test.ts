import { describe, expect, it } from "vitest";
import type { FactureRepository } from "@/application/ports/facture-repository";
import { CreerFacture } from "@/application/use-cases/creer-facture";
import { EnvoyerFacture } from "@/application/use-cases/envoyer-facture";
import type { Facture } from "@/domain/facture";
import { EmailSenderMemoire } from "../helpers/email-sender-memoire";
import { FactureRepositoryMemoire } from "../helpers/facture-repository-memoire";
import { courriel, INCONNU, LOGEMENT, TENANT } from "../helpers/identifiants-bords";
import { TenantRepositoryMemoire } from "../helpers/tenant-repository-memoire";

const tenantId = TENANT;
const logementId = LOGEMENT;
const emailClient = courriel("client.bords");

/** Repo ne servant qu'une facture sans nom ni échéance (cas non atteignable via CreerFacture). */
function factureSansNom(clientEmail: string): FactureRepository {
  const facture: Facture = {
    id: "f-0001",
    tenantId,
    logementId,
    reservationId: null,
    numero: "FAC-2026-0400",
    clientNom: null as unknown as string,
    clientEmail,
    dateEmission: "2026-11-20",
    echeance: null,
    montantHtCentimes: 10_000,
    tvaCentimes: 0,
    taxeSejourCentimes: 0,
    montantTtcCentimes: 10_000,
    statut: "emise",
    notes: null,
    lignes: [
      {
        id: "l-1",
        designation: "Séjour",
        quantite: 1,
        prixUnitaireCentimes: 10_000,
        totalCentimes: 10_000,
      },
    ],
    createdAt: new Date(),
    updatedAt: new Date(),
  };
  return {
    creer: async () => facture,
    listerParMois: async () => [],
    listerAEcheance: async () => [],
    trouver: async () => facture,
    changerStatut: async () => facture,
  };
}

const urls = { baseUrl: "https://lcd.test" };

describe("EnvoyerFacture — bords", () => {
  it("refuse une facture introuvable", async () => {
    await expect(
      new EnvoyerFacture(
        new FactureRepositoryMemoire(),
        new TenantRepositoryMemoire(),
        new EmailSenderMemoire(),
      ).executer({
        tenantId,
        factureId: INCONNU,
        ...urls,
      }),
    ).rejects.toMatchObject({ code: "FACTURE_INVALIDE" });
  });

  it("envoie une relance sans nom ni échéance, et retombe sur le nom par défaut", async () => {
    const factures = factureSansNom(emailClient);
    const email = new EmailSenderMemoire();
    await new EnvoyerFacture(
      factures,
      new TenantRepositoryMemoire(),
      email,
    ).executer({
      tenantId,
      factureId: "f-0001",
      ...urls,
      type: "relance",
    });

    const message = email.messages[0]!;
    expect(message.text).toContain("Bonjour,");
    expect(message.text).not.toContain("Échéance");
    expect(message.text).toContain("LCD Parc");
  });

  it("envoie un premier envoi sans nom ni échéance", async () => {
    const factures = factureSansNom(emailClient);
    const email = new EmailSenderMemoire();
    await new EnvoyerFacture(
      factures,
      new TenantRepositoryMemoire(),
      email,
    ).executer({
      tenantId,
      factureId: "f-0001",
      ...urls,
    });

    const message = email.messages[0]!;
    expect(message.text).toContain("Bonjour,");
    expect(message.text).not.toContain("Échéance");
    expect(message.text).toContain("Statut : émise");
  });
});
