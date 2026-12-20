import { describe, expect, it } from "vitest";
import {
  montantCryptoEnCentimes,
  modePaiementValide,
} from "@/domain/paiement";

describe("paiement crypto", () => {
  it("accepte le mode crypto et stripe", () => {
    expect(modePaiementValide("crypto")).toBe(true);
    expect(modePaiementValide("stripe")).toBe(true);
  });

  it("convertit sans flottant", () => {
    expect(montantCryptoEnCentimes("0.0005", "100000")).toBe(5_000);
    expect(montantCryptoEnCentimes("0,001", "95000")).toBe(9_500);
    expect(montantCryptoEnCentimes("1.23456789", "0.85")).toBe(105);
  });

  it("refuse les valeurs invalides", () => {
    expect(montantCryptoEnCentimes("abc", "100")).toBeNull();
    expect(montantCryptoEnCentimes("0", "100")).toBeNull();
    expect(montantCryptoEnCentimes("1", "-2")).toBeNull();
  });
});
