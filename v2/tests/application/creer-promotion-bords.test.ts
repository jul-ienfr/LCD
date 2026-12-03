import { describe, expect, it } from "vitest";
import { CreerPromotion } from "@/application/use-cases/creer-promotion";
import { PromotionsRepositoryMemoire } from "../helpers/promotions-repository-memoire";

const tenantId = "t-promo0001";

function cas() {
  return new CreerPromotion(new PromotionsRepositoryMemoire());
}

describe("CreerPromotion — validations complémentaires", () => {
  it("exige un tenant", async () => {
    await expect(
      cas().executer({ tenantId: "", code: "PROMO-1", type: "montant", valeur: 1_000 }),
    ).rejects.toMatchObject({ code: "TENANT_INVALIDE" });
  });

  it("refuse une borne de nuits hors 1–60", async () => {
    await expect(
      cas().executer({
        tenantId,
        code: "PROMO-1",
        type: "montant",
        valeur: 1_000,
        minNuits: 0,
      }),
    ).rejects.toMatchObject({ code: "PROMOTION_INVALIDE" });
    await expect(
      cas().executer({
        tenantId,
        code: "PROMO-1",
        type: "montant",
        valeur: 1_000,
        maxNuits: 61,
      }),
    ).rejects.toMatchObject({ code: "PROMOTION_INVALIDE" });
  });

  it("refuse un montant minimum négatif", async () => {
    await expect(
      cas().executer({
        tenantId,
        code: "PROMO-1",
        type: "montant",
        valeur: 1_000,
        minMontantCentimes: -1,
      }),
    ).rejects.toMatchObject({ code: "PROMOTION_INVALIDE" });
  });

  it("refuse une date de début invalide", async () => {
    await expect(
      cas().executer({
        tenantId,
        code: "PROMO-1",
        type: "montant",
        valeur: 1_000,
        debutAt: new Date("pas-une-date"),
      }),
    ).rejects.toMatchObject({ code: "PROMOTION_INVALIDE" });
  });

  it("refuse une date de fin invalide", async () => {
    await expect(
      cas().executer({
        tenantId,
        code: "PROMO-1",
        type: "montant",
        valeur: 1_000,
        debutAt: new Date("2027-06-01T00:00:00Z"),
        finAt: new Date("pas-une-date"),
      }),
    ).rejects.toMatchObject({ code: "PROMOTION_INVALIDE" });
  });

  it("omet les conditions non renseignées et gère l'identifiant de logement", async () => {
    const promotion = await cas().executer({
      tenantId,
      code: "LOCALE",
      type: "montant",
      valeur: 2_000,
      logementId: "l-promo0002",
    });
    expect(promotion.conditions).toEqual({ logementId: "l-promo0002" });
  });

  it("accepte un pourcentage à 100 et des dates ordonnées", async () => {
    const promotion = await cas().executer({
      tenantId,
      code: "ETE",
      type: "pourcentage",
      valeur: 100,
      minNuits: 1,
      maxNuits: 60,
      minMontantCentimes: 0,
      debutAt: new Date("2027-06-01T00:00:00Z"),
      finAt: new Date("2027-06-30T00:00:00Z"),
    });
    expect(promotion.valeur).toBe(100);
    expect(promotion.conditions.minMontantCentimes).toBe(0);
  });
});
