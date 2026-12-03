import { describe, expect, it } from "vitest";
import {
  accentContrasteSuffisant,
  adresseContactValide,
  emailContactValide,
  nomMarqueValide,
  styleIdentite,
  telephoneContactValide,
} from "@/domain/identite-site";

/**
 * Identité de site — validations de contact (couverture 100 %, FR-030).
 */

describe("emailContactValide", () => {
  it("accepte une adresse de format réel", () => {
    expect(emailContactValide("contact@lcd-example.fr")).toBe(true);
    expect(emailContactValide("jean.dupont@example.com")).toBe(true);
  });

  it("refuse une adresse incomplète ou espacée", () => {
    expect(emailContactValide("pas-un-email")).toBe(false);
    expect(emailContactValide("contact@example")).toBe(false);
    expect(emailContactValide("contact @example.com")).toBe(false);
    expect(emailContactValide("")).toBe(false);
  });
});

describe("telephoneContactValide", () => {
  it("accepte un numéro français réel", () => {
    expect(telephoneContactValide("0612345678")).toBe(true);
    expect(telephoneContactValide("+33 6 12 34 56 78")).toBe(true);
    expect(telephoneContactValide("01.23.45.67.89")).toBe(true);
  });

  it("refuse un numéro trop court ou avec des lettres", () => {
    expect(telephoneContactValide("12345")).toBe(false);
    expect(telephoneContactValide("06 12 34 ABC")).toBe(false);
  });
});

describe("adresseContactValide", () => {
  it("accepte une adresse sans chevrons", () => {
    expect(adresseContactValide("1 rue des Lilas, 75017 Paris")).toBe(true);
    expect(adresseContactValide("")).toBe(true);
  });

  it("refuse les chevrons et les adresses trop longues", () => {
    expect(adresseContactValide("<script>")).toBe(false);
    expect(adresseContactValide("a > b")).toBe(false);
    expect(adresseContactValide("x".repeat(201))).toBe(false);
    expect(adresseContactValide("x".repeat(200))).toBe(true);
  });
});

describe("nomMarqueValide", () => {
  it("borne le nom entre 2 et 60 caractères", () => {
    expect(nomMarqueValide("LCD")).toBe(true);
    expect(nomMarqueValide("A")).toBe(false);
    expect(nomMarqueValide("x".repeat(60))).toBe(true);
    expect(nomMarqueValide("x".repeat(61))).toBe(false);
  });

  it("refuse les chevrons", () => {
    expect(nomMarqueValide("<b>")).toBe(false);
    expect(nomMarqueValide("a<b")).toBe(false);
  });
});

describe("accentContrasteSuffisant — couleur invalide", () => {
  it("refuse une valeur qui n'est pas un hexadécimal", () => {
    expect(accentContrasteSuffisant("bleu")).toBe(false);
    expect(accentContrasteSuffisant("")).toBe(false);
  });
});

describe("styleIdentite — accent invalide", () => {
  it("renvoie une chaîne vide pour un accent hors format hexadécimal", () => {
    expect(styleIdentite("bleu")).toBe("");
    expect(styleIdentite("")).toBe("");
  });
});
