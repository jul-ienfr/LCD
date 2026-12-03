import { describe, expect, it } from "vitest";
import {
  codeExtraValide,
  extraValide,
  quantiteExtraValide,
  refCommandeExtraValide,
  TRANSITIONS_COMMANDE_EXTRA,
} from "@/domain/extra";

/**
 * Extras — validations (couverture 100 %, FR-030).
 */

describe("codeExtraValide", () => {
  it("accepte un code en minuscules avec tirets", () => {
    expect(codeExtraValide("menage")).toBe(true);
    expect(codeExtraValide("a")).toBe(true);
    expect(codeExtraValide("lit-bebe")).toBe(true);
    expect(codeExtraValide("a".repeat(40))).toBe(true);
  });

  it("refuse les majuscules, les tirets en bord et les codes trop longs", () => {
    expect(codeExtraValide("Menage")).toBe(false);
    expect(codeExtraValide("-menage")).toBe(false);
    expect(codeExtraValide("menage-")).toBe(false);
    expect(codeExtraValide("a".repeat(41))).toBe(false);
    expect(codeExtraValide("")).toBe(false);
    expect(codeExtraValide("lit_bebe")).toBe(false);
  });
});

describe("extraValide", () => {
  it("accepte un extra simple, avec ou sans description", () => {
    expect(extraValide({ nom: "Lit bébé", prixCentimes: 1_500 })).toBe(true);
    expect(
      extraValide({ nom: "Lit bébé", prixCentimes: 0, description: null }),
    ).toBe(true);
    expect(
      extraValide({ nom: "Lit bébé", prixCentimes: 1_500, description: "" }),
    ).toBe(true);
  });

  it("refuse un nom trop court ou trop long", () => {
    expect(extraValide({ nom: "a", prixCentimes: 100 })).toBe(false);
    expect(extraValide({ nom: "   x   ", prixCentimes: 100 })).toBe(false);
    expect(
      extraValide({ nom: "x".repeat(121), prixCentimes: 100 }),
    ).toBe(false);
  });

  it("refuse un prix non entier ou négatif", () => {
    expect(extraValide({ nom: "Lit bébé", prixCentimes: -1 })).toBe(false);
    expect(extraValide({ nom: "Lit bébé", prixCentimes: 10.5 })).toBe(false);
  });

  it("refuse une description trop longue", () => {
    expect(
      extraValide({
        nom: "Lit bébé",
        prixCentimes: 100,
        description: "x".repeat(1_001),
      }),
    ).toBe(false);
    expect(
      extraValide({
        nom: "Lit bébé",
        prixCentimes: 100,
        description: "x".repeat(1_000),
      }),
    ).toBe(true);
  });
});

describe("quantiteExtraValide", () => {
  it("borne la quantité entre 1 et 20 entiers", () => {
    expect(quantiteExtraValide(1)).toBe(true);
    expect(quantiteExtraValide(20)).toBe(true);
    expect(quantiteExtraValide(0)).toBe(false);
    expect(quantiteExtraValide(21)).toBe(false);
    expect(quantiteExtraValide(1.5)).toBe(false);
  });
});

describe("refCommandeExtraValide", () => {
  it("accepte une référence de 8 à 64 caractères alphanumériques", () => {
    expect(refCommandeExtraValide("ABCD1234")).toBe(true);
    expect(refCommandeExtraValide("a".repeat(64))).toBe(true);
    expect(refCommandeExtraValide("a".repeat(65))).toBe(false);
    expect(refCommandeExtraValide("abc")).toBe(false);
    expect(refCommandeExtraValide("ref_1234")).toBe(false);
  });
});

describe("TRANSITIONS_COMMANDE_EXTRA", () => {
  it("ne permet aucune sortie depuis un statut terminal", () => {
    expect(TRANSITIONS_COMMANDE_EXTRA.refusee).toEqual([]);
    expect(TRANSITIONS_COMMANDE_EXTRA.livree).toEqual([]);
    expect(TRANSITIONS_COMMANDE_EXTRA.demandee).toContain("confirmee");
    expect(TRANSITIONS_COMMANDE_EXTRA.confirmee).toContain("livree");
  });
});
