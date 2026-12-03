import { describe, expect, it } from "vitest";
import { creerZip } from "@/domain/zip";

/**
 * ZIP — branches de bord : contenu binaire et nom invalide
 * (couverture 100 %).
 */
describe("zip : bords", () => {
  it("accepte un contenu fourni en octets bruts", () => {
    const archive = creerZip([
      { nom: "binaire.bin", contenu: new Uint8Array([1, 2, 3, 4]) },
    ]);
    expect(archive.length).toBeGreaterThan(0);
    // Signature d'entrée locale.
    expect(archive[0]).toBe(0x50);
    expect(archive[1]).toBe(0x4b);
  });

  it("refuse un nom de fichier vide", () => {
    expect(() => creerZip([{ nom: "", contenu: "x" }])).toThrow(
      "ZIP : nom de fichier invalide.",
    );
  });

  it("refuse une archive vide", () => {
    expect(() => creerZip([])).toThrow("ZIP : aucun fichier.");
  });
});
