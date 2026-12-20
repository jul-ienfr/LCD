import { describe, expect, it } from "vitest";
import {
  PSEUDO_LOCALE,
  estPseudoLocale,
  pseudoLocaliser,
  pseudoLocaliserArbre,
} from "@/lib/i18n/pseudo-locale";

describe("pseudo-locale en-XA", () => {
  it("reconnaît uniquement le code de recette", () => {
    expect(estPseudoLocale(PSEUDO_LOCALE)).toBe(true);
    expect(estPseudoLocale("en")).toBe(false);
    expect(estPseudoLocale(null)).toBe(false);
  });

  it("accentue, encadre et allonge le texte", () => {
    const sortie = pseudoLocaliser("Reserver");
    expect(sortie.startsWith("⟦")).toBe(true);
    expect(sortie.endsWith("⟧")).toBe(true);
    expect(sortie).toContain("Réšérvér");
    expect(sortie.length).toBeGreaterThan("Reserver".length + 2);
  });

  it("ne touche pas aux placeholders ni aux branches ICU", () => {
    const sortie = pseudoLocaliser(
      "Bonjour {nom}, {voyageurs, plural, one {# voyageur} other {# voyageurs}}",
    );
    expect(sortie).toContain("{nom}");
    expect(sortie).toContain(
      "{voyageurs, plural, one {# voyageur} other {# voyageurs}}",
    );
  });

  it("découpe la rallonge pour laisser le texte se replier", () => {
    const sortie = pseudoLocaliser("Une longue phrase de paragraphe à tester");
    expect(sortie).toContain("·");
    expect(sortie).not.toMatch(/·{7,}/);
  });

  it("pseudo-traduit récursivement un catalogue", () => {
    const catalogue = { a: "Maison", b: { c: ["Piscine"] } };
    const sortie = pseudoLocaliserArbre(catalogue);
    expect(sortie.a).toContain("Máíšóñ");
    expect(sortie.b.c[0]).toContain("Píšçíñé");
  });
});
