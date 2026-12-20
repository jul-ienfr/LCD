import { describe, expect, it } from "vitest";
import {
  LANGUES,
  LANGUES_VOYAGEUR,
  dictionnaire,
  langueDepuisParam,
} from "@/lib/i18n";

describe("i18n voyageur", () => {
  it("retombe sur le français", () => {
    expect(langueDepuisParam(undefined)).toBe("fr");
    expect(langueDepuisParam("xx")).toBe("fr");
    expect(langueDepuisParam("EN")).toBe("en");
    expect(langueDepuisParam("de")).toBe("de");
  });

  it("sert le néerlandais publié (FR-015) côté voyageur", () => {
    expect(langueDepuisParam("nl")).toBe("nl");
    expect(langueDepuisParam("NL")).toBe("nl");
    // Le staff garde ses cinq langues : le néerlandais n'y entre pas.
    expect(LANGUES).toEqual(["fr", "en", "it", "es", "de"]);
    expect(LANGUES_VOYAGEUR).toEqual([
      "fr", "en", "de", "nl", "es", "it", "pt", "pl", "ru",
      "zh-CN", "ja", "ar", "uk", "ro",
      "hi", "bn", "id", "ur",
    ]);
  });

  it("fournit les mêmes clés dans les 6 langues voyageur", () => {
    const clesFr = Object.keys(dictionnaire("fr")).sort();
    for (const langue of LANGUES_VOYAGEUR) {
      expect(Object.keys(dictionnaire(langue)).sort(), langue).toEqual(clesFr);
    }
  });

  it("traduit les libellés et les statuts", () => {
    expect(dictionnaire("en").votreSejour).toBe("Your stay");
    expect(dictionnaire("it").votreSejour).toBe("Il tuo soggiorno");
    expect(dictionnaire("es").votreSejour).toBe("Tu estancia");
    expect(dictionnaire("de").votreSejour).toBe("Ihr Aufenthalt");
    expect(dictionnaire("nl").votreSejour).toBe("Uw verblijf");
    expect(dictionnaire("en").statutsCommande.demandee).toBe("Requested");
    expect(dictionnaire("de").statutsIncident.en_cours).toBe(
      "In Bearbeitung",
    );
    expect(dictionnaire("nl").statutsIncident.en_cours).toBe(
      "In behandeling",
    );
  });

  it("n’a aucun libellé vide", () => {
    for (const langue of LANGUES_VOYAGEUR) {
      const d = dictionnaire(langue);
      for (const [cle, valeur] of Object.entries(d)) {
        if (typeof valeur === "string") {
          expect(valeur.trim().length, `${langue}.${cle}`).toBeGreaterThan(0);
        }
      }
    }
  });
});
