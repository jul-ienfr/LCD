import { describe, expect, it } from "vitest";
import {
  FOURNISSEURS_INTEGRATION,
  LIBELLES_FOURNISSEUR_INTEGRATION,
  fournisseurIntegrationValide,
} from "@/application/ports/api-integrations";

describe("api-integrations", () => {
  it("accepte chaque fournisseur déclaré", () => {
    for (const fournisseur of FOURNISSEURS_INTEGRATION) {
      expect(fournisseurIntegrationValide(fournisseur)).toBe(true);
      expect(LIBELLES_FOURNISSEUR_INTEGRATION[fournisseur]).toBeTruthy();
    }
  });

  it("refuse un fournisseur inconnu", () => {
    expect(fournisseurIntegrationValide("inconnu")).toBe(false);
  });
});
