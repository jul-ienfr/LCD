import { describe, expect, it } from "vitest";
import { couperLignes } from "@/domain/guide-export";

describe("couperLignes", () => {
  it("coupe aux mots sans dépasser la largeur", () => {
    const lignes = couperLignes("Le wifi est disponible dans tout le logement.", 20);
    expect(lignes.length).toBeGreaterThan(1);
    for (const ligne of lignes) expect(ligne.length).toBeLessThanOrEqual(20);
    expect(lignes.join(" ")).toContain("wifi");
  });

  it("conserve les paragraphes vides", () => {
    expect(couperLignes("Premier\n\nSecond", 40)).toEqual([
      "Premier",
      "",
      "Second",
    ]);
  });

  it("coupe un mot trop long", () => {
    const lignes = couperLignes("A".repeat(50), 20);
    expect(lignes[0]).toHaveLength(20);
  });
});
