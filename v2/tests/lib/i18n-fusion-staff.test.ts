import { describe, expect, it } from "vitest";
import {
  aCatalogueStaff,
  couvertureStaff,
  fusionnerSections,
} from "@/lib/i18n/catalogues/staff";

describe("repli partiel et couverture staff (T057)", () => {
  it("fusionne une section partielle avec le français, clé par clé", () => {
    const fr = {
      titre: "Titre français",
      action: "Action française",
      statuts: { actif: "Actif", clos: "Clos", brouillon: "Brouillon" },
    };
    const partiel = { action: "Akcja polska", statuts: { clos: "Zamknięty" } };
    const rendu = fusionnerSections(fr, partiel);
    expect(rendu).toEqual({
      titre: "Titre français",
      action: "Akcja polska",
      statuts: { actif: "Actif", clos: "Zamknięty", brouillon: "Brouillon" },
    });
    // La section française n'est pas mutée par la fusion.
    expect(fr.action).toBe("Action française");
    expect(fr.statuts.clos).toBe("Clos");
  });

  it("rend la base française si la section locale est absente ou invalide", () => {
    const fr = { titre: "Titre", compteur: 3 };
    expect(fusionnerSections(fr, undefined)).toBe(fr);
    expect(fusionnerSections(fr, null)).toBe(fr);
    expect(fusionnerSections(fr, "texte")).toBe(fr);
    expect(fusionnerSections(fr, 42)).toBe(fr);
  });

  it("mesure la couverture des 18 catalogues complets et 0 % pour l'inconnu", () => {
    expect(couvertureStaff("fr")).toBe(100);
    for (const code of ["en", "de", "es", "it", "nl", "pt", "pl", "ru", "zh-CN", "ja", "ar", "uk", "ro", "hi", "bn", "id", "ur"]) {
      expect(couvertureStaff(code), code).toBe(100);
    }
    expect(couvertureStaff("pl")).toBe(100);
    expect(couvertureStaff("xx")).toBe(0);
    expect(couvertureStaff(null)).toBe(0);
    expect(aCatalogueStaff("pl")).toBe(true);
    expect(aCatalogueStaff("xx")).toBe(false);
    expect(aCatalogueStaff(null)).toBe(false);
  });
});
