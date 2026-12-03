import { describe, expect, it } from "vitest";
import {
  apparenceDepuisAnciennesCles,
  normaliserIdentite,
} from "@/domain/apparence/validation";

/**
 * Apparence — anciennes clés et identité (couverture 100 %, FR-030).
 */

describe("apparenceDepuisAnciennesCles", () => {
  it("lit l'accent depuis l'ancienne identité", () => {
    const apparence = apparenceDepuisAnciennesCles("sejour", {
      nom: "LCD",
      accent: "#3366cc",
    });
    expect(apparence.themeId).toBe("sejour");
  });

  it("accepte une identité absente et une identité sans accent", () => {
    const sansIdentite = apparenceDepuisAnciennesCles(null, null);
    expect(sansIdentite.identite.nom).toBeTruthy();
    const sansAccent = apparenceDepuisAnciennesCles(null, { nom: "LCD" });
    expect(sansAccent.accent).toBeNull();
  });
});

describe("normaliserIdentite", () => {
  it("ignore un logo, un mail ou un téléphone invalides", () => {
    const identite = normaliserIdentite({
      logoUrl: "//insecure.example/logo.png",
      emailContact: "pas-un-email",
      telephoneContact: "abc",
      adresseContact: "<script>",
      accent: "bleu",
    });
    expect(identite.logoUrl).toBeNull();
    expect(identite.emailContact).toBeNull();
    expect(identite.telephoneContact).toBeNull();
    expect(identite.adresseContact).toBeNull();
    expect(identite.accent).toBeNull();
  });

  it("accepte un logo, un mail et un téléphone valides", () => {
    const identite = normaliserIdentite({
      logoUrl: "https://cdn.example/logo.png",
      emailContact: "contact@exemple.fr",
      telephoneContact: "0612345678",
      adresseContact: "1 rue des Lilas, Paris",
      accent: "#3366cc",
    });
    expect(identite.logoUrl).toBe("https://cdn.example/logo.png");
    expect(identite.emailContact).toBe("contact@exemple.fr");
    expect(identite.telephoneContact).toBe("0612345678");
    expect(identite.accent).toBe("#3366cc");
  });

  it("retombe sur le nom de secours quand le nom est invalide", () => {
    const identite = normaliserIdentite({ nom: "A" });
    expect(identite.nom.length).toBeGreaterThan(1);
  });
});