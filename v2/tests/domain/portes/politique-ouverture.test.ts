import { describe, expect, it } from "vitest";
import type { PorteResolue } from "@/domain/portes/porte";
import {
  deciderAvantAppel,
  motifDepuisReponseHa,
} from "@/domain/portes/politique-ouverture";

function resolution(actif = true): PorteResolue {
  return {
    porte: {
      id: "p1",
      tenantId: "t1",
      siteId: "s1",
      intercomId: "i1",
      code: "hall",
      type: "gache_immeuble",
      scriptCible: "unlock_front",
      guardProfile: "standard",
      actif,
    },
    site: {
      id: "s1",
      tenantId: "t1",
      code: "site_santa_severa",
      nom: "Santa Severa",
      boxId: "box-sud",
      baseUrl: "https://ha.example.test",
      runtime: "ha",
      actif: true,
    },
    deviceApiId: 12345,
  };
}

describe("politique d'ouverture — décision avant appel", () => {
  it("refuse une demande non confirmée, même si tout le reste est valide", () => {
    expect(deciderAvantAppel(resolution(), false)).toEqual({
      issue: "refused",
      motif: "confirmation_requise",
    });
  });

  it("refuse une résolution absente en non_autorise (pas de fuite d'existence)", () => {
    expect(deciderAvantAppel(null, true)).toEqual({
      issue: "refused",
      motif: "non_autorise",
    });
  });

  it("refuse une porte inactive", () => {
    expect(deciderAvantAppel(resolution(false), true)).toEqual({
      issue: "refused",
      motif: "porte_inactive",
    });
  });

  it("autorise une résolution valide confirmée", () => {
    expect(deciderAvantAppel(resolution(), true)).toEqual({
      issue: "performed",
      motif: "",
    });
  });
});

describe("politique d'ouverture — traduction de la réponse HA", () => {
  it("accepte ok et vide comme exécuté", () => {
    expect(motifDepuisReponseHa("ok")).toBe("");
    expect(motifDepuisReponseHa("")).toBe("");
    expect(motifDepuisReponseHa(" OK ")).toBe("");
  });

  it("remonte cooldown_active tel quel", () => {
    expect(motifDepuisReponseHa("cooldown_active")).toBe("cooldown_active");
  });

  it("convertit disabled et outside_schedule en garde_refusee", () => {
    expect(motifDepuisReponseHa("disabled")).toBe("garde_refusee");
    expect(motifDepuisReponseHa("outside_schedule")).toBe("garde_refusee");
  });

  it("ne laisse jamais passer une valeur inconnue comme succès", () => {
    expect(motifDepuisReponseHa("weird_new_value")).toBe("garde_refusee");
    expect(motifDepuisReponseHa(undefined)).toBe("garde_refusee");
    expect(motifDepuisReponseHa({ ok: true })).toBe("garde_refusee");
  });
});
