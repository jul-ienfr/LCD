import { describe, expect, it } from "vitest";
import { CreerFacture } from "@/application/use-cases/creer-facture";
import { FactureRepositoryMemoire } from "../helpers/facture-repository-memoire";

const tenantId = "t-fact0001";
const logementId = "l-fact0002";

const base = {
  tenantId,
  logementId,
  numero: "FAC-2026-0401",
  clientNom: "Client Facture",
  dateEmission: "2026-11-20",
  tvaCentimes: 0,
  taxeSejourCentimes: 0,
  lignes: [{ designation: "Séjour", quantite: 1, prixUnitaireCentimes: 10_000 }],
};

function cas() {
  return new CreerFacture(new FactureRepositoryMemoire());
}

describe("CreerFacture — validations complémentaires", () => {
  it("exige le tenant et le logement", async () => {
    await expect(
      cas().executer({ ...base, tenantId: "" }),
    ).rejects.toMatchObject({ code: "TENANT_INVALIDE" });
    await expect(
      cas().executer({ ...base, logementId: "" }),
    ).rejects.toMatchObject({ code: "TENANT_INVALIDE" });
  });

  it("refuse un nom de client hors bornes", async () => {
    await expect(
      cas().executer({ ...base, clientNom: "A" }),
    ).rejects.toMatchObject({ code: "FACTURE_INVALIDE" });
    await expect(
      cas().executer({ ...base, clientNom: "x".repeat(121) }),
    ).rejects.toMatchObject({ code: "FACTURE_INVALIDE" });
  });

  it("refuse une date d'émission invalide", async () => {
    await expect(
      cas().executer({ ...base, dateEmission: "20/11/2026" }),
    ).rejects.toMatchObject({ code: "FACTURE_INVALIDE" });
  });

  it("refuse une TVA et une taxe de séjour invalides", async () => {
    await expect(
      cas().executer({ ...base, tvaCentimes: -1 }),
    ).rejects.toMatchObject({ code: "FACTURE_INVALIDE" });
    await expect(
      cas().executer({ ...base, taxeSejourCentimes: 1.5 }),
    ).rejects.toMatchObject({ code: "FACTURE_INVALIDE" });
  });

  it("refuse une ligne invalide (désignation, quantité, prix)", async () => {
    await expect(
      cas().executer({
        ...base,
        lignes: [{ designation: "A", quantite: 1, prixUnitaireCentimes: 100 }],
      }),
    ).rejects.toMatchObject({ code: "FACTURE_INVALIDE" });
    await expect(
      cas().executer({
        ...base,
        lignes: [{ designation: "Séjour", quantite: 0, prixUnitaireCentimes: 100 }],
      }),
    ).rejects.toMatchObject({ code: "FACTURE_INVALIDE" });
    await expect(
      cas().executer({
        ...base,
        lignes: [{ designation: "Séjour", quantite: 1, prixUnitaireCentimes: -1 }],
      }),
    ).rejects.toMatchObject({ code: "FACTURE_INVALIDE" });
  });

  it("normalise les champs facultatifs et accepte une échéance postérieure", async () => {
    const facture = await cas().executer({
      ...base,
      reservationId: "resa-fact",
      clientEmail: "  [EMAIL_15]  ",
      echeance: "2026-12-05",
      notes: "  Merci  ",
    });
    expect(facture.reservationId).toBe("resa-fact");
    expect(facture.clientEmail).toBe("[EMAIL_15]");
    expect(facture.echeance).toBe("2026-12-05");
    expect(facture.notes).toBe("Merci");
  });

  it("laisse vides les champs facultatifs absents", async () => {
    const facture = await cas().executer(base);
    expect(facture.reservationId).toBeNull();
    expect(facture.clientEmail).toBeNull();
    expect(facture.echeance).toBeNull();
    expect(facture.notes).toBeNull();
  });
});
