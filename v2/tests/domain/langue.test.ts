import { describe, expect, it } from "vitest";
import {
  depuisAcceptLanguage,
  langueInfo,
  normaliserCode,
  regionDe,
} from "@/domain/langue";

describe("normalisation des codes de langue", () => {
  it("accepte les variantes et refuse le vide", () => {
    expect(normaliserCode(null)).toBeNull();
    expect(normaliserCode("")).toBeNull();
    expect(normaliserCode("   ")).toBeNull();
    expect(normaliserCode("pt-BR")).toBe("pt");
    expect(normaliserCode("PT_br")).toBe("pt");
    expect(normaliserCode("zh-TW")).toBe("zh-CN");
    expect(normaliserCode("inconnu")).toBeNull();
  });

  it("extrait la région quand elle existe", () => {
    expect(regionDe("pt_BR")).toBe("BR");
    expect(regionDe("fr")).toBeNull();
  });
});

describe("négociation Accept-Language", () => {
  it("suit la qualité et ignore les entrées non servies", () => {
    expect(depuisAcceptLanguage(null, ["fr"])).toBeNull();
    expect(depuisAcceptLanguage("de-DE,fr;q=0.8", ["fr", "de"])).toBe("de");
    expect(depuisAcceptLanguage("xx,fr;q=0.5", ["fr"])).toBe("fr");
  });

  it("ignore le joker et retourne null sans correspondance", () => {
    expect(depuisAcceptLanguage("*", ["fr"])).toBeNull();
    expect(depuisAcceptLanguage("xx", ["fr"])).toBeNull();
  });
});

describe("langueInfo", () => {
  it("replie sur le français pour un code inconnu", () => {
    expect(langueInfo("inconnu").code).toBe("fr");
  });
});
