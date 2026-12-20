import { describe, expect, it } from "vitest";
import {
  categorieLieuValide,
  nomLieuValide,
  recommandationsVisibles,
  urlLieuValide,
} from "@/domain/recommandation-guide";

function lieu(partiel: Record<string, unknown> = {}) {
  return {
    id: "l1",
    nom: "Chez Marcel",
    ordre: 0,
    visibleGuide: true,
    ...partiel,
  } as {
    id: string;
    nom: string;
    ordre: number;
    visibleGuide: boolean;
  };
}

describe("recommandations du guide", () => {
  it("valide noms, catégories et liens", () => {
    expect(nomLieuValide("Chez Marcel")).toBe(true);
    expect(nomLieuValide("x")).toBe(false);
    expect(categorieLieuValide("restaurant")).toBe(true);
    expect(categorieLieuValide("inconnu")).toBe(false);
    expect(urlLieuValide(null)).toBe(true);
    expect(urlLieuValide("https://exemple.fr")).toBe(true);
    expect(urlLieuValide("javascript:alert(1)")).toBe(false);
  });

  it("n'affiche que les lieux visibles, triés par ordre puis nom", () => {
    const lieux = recommandationsVisibles([
      lieu({ id: "b", nom: "B", ordre: 2 }),
      lieu({ id: "a", nom: "A", ordre: 1 }),
      lieu({ id: "cache", nom: "C", ordre: 0, visibleGuide: false }),
      lieu({ id: "c", nom: "C", ordre: 2 }),
    ]);
    expect(lieux.map((entree) => entree.id)).toEqual(["a", "b", "c"]);
  });
});

describe("URL de lieu illisible", () => {
  it("refuse une chaîne qui n'est pas une URL", () => {
    expect(urlLieuValide("pas une url")).toBe(false);
    expect(urlLieuValide("ftp://exemple.fr")).toBe(false);
  });
});
