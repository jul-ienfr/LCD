import { describe, expect, it } from "vitest";
import {
  deciderAvantAppel,
  motifDepuisReponseHa,
  motifSansBox,
} from "@/domain/portes/politique-ouverture";

describe("deciderAvantAppel — bords", () => {
  it("refuse une porte inactive", () => {
    expect(
      deciderAvantAppel(
        { porte: { id: "p1", actif: false }, entiteId: "e1" } as never,
        true,
      ),
    ).toEqual({ issue: "refused", motif: "porte_inactive" });
  });

  it("confirme une porte active", () => {
    expect(
      deciderAvantAppel(
        { porte: { id: "p1", actif: true }, entiteId: "e1" } as never,
        true,
      ),
    ).toEqual({ issue: "performed", motif: "" });
  });
});

describe("motifDepuisReponseHa — bords", () => {
  it("traduit chaque motif connu", () => {
    expect(motifDepuisReponseHa("cooldown_active")).toBe("cooldown_active");
    expect(motifDepuisReponseHa("confirmation_requise")).toBe(
      "confirmation_requise",
    );
    expect(motifDepuisReponseHa("non_autorise")).toBe("non_autorise");
    expect(motifDepuisReponseHa("porte_inconnue")).toBe("porte_inconnue");
    expect(motifDepuisReponseHa("porte_inactive")).toBe("porte_inactive");
  });

  it("accepte les réponses neutres", () => {
    expect(motifDepuisReponseHa("")).toBe("");
    expect(motifDepuisReponseHa(" OK ")).toBe("");
    expect(motifDepuisReponseHa("performed")).toBe("");
  });

  it("refuse par défaut un motif inconnu ou non textuel", () => {
    expect(motifDepuisReponseHa("disabled")).toBe("garde_refusee");
    expect(motifDepuisReponseHa(null)).toBe("garde_refusee");
  });
});

describe("motifSansBox", () => {
  it("signale une box injoignable", () => {
    expect(motifSansBox()).toBe("box_injoignable");
  });
});
