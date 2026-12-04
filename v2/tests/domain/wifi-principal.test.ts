/**
 * Tests des helpers du réseau principal : SSID valide et mot de passe
 * d'administration Livebox dérivé de la clé d'étiquette.
 */
import { describe, expect, it } from "vitest";
import {
  SSID_MAX,
  motDePasseAdminParDefaut,
  ssidPrincipalValide,
} from "@/domain/wifi-invite";
import { ErreurMetier } from "@/domain/erreurs";

describe("ssidPrincipalValide", () => {
  it("accepte un SSID normal", () => {
    expect(ssidPrincipalValide("Livebox-1234")).toBe(true);
    expect(ssidPrincipalValide("a".repeat(SSID_MAX))).toBe(true);
  });

  it("refuse un SSID vide ou blanc", () => {
    expect(ssidPrincipalValide("")).toBe(false);
    expect(ssidPrincipalValide("   ")).toBe(false);
  });

  it("refuse un SSID trop long", () => {
    expect(ssidPrincipalValide("a".repeat(SSID_MAX + 1))).toBe(false);
  });
});

describe("motDePasseAdminParDefaut", () => {
  it("rend les 8 premiers caractères de la clé d'étiquette", () => {
    expect(motDePasseAdminParDefaut("ABCDEFGH1234")).toBe("ABCDEFGH");
  });

  it("refuse une clé trop courte", () => {
    expect(() => motDePasseAdminParDefaut("ABC")).toThrow(ErreurMetier);
    expect(() => motDePasseAdminParDefaut("ABCDEFG")).toThrow(/trop courte/u);
  });
});
