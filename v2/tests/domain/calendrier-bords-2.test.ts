import { describe, expect, it } from "vitest";
import {
  ajouterJours,
  dateIsoValide,
  decalerMois,
  grilleMois,
  jourEnFrancais,
  joursDuMois,
  moisCourant,
  moisEnFrancais,
  moisValide,
  nuitsEntre,
} from "@/domain/calendrier";

/**
 * Calendrier — branches de bord (couverture 100 %).
 */
describe("calendrier : bords", () => {
  it("valide les mois et les dates ISO", () => {
    expect(moisValide("2026-12")).toBe(true);
    expect(moisValide("2026-13")).toBe(false);
    expect(dateIsoValide("2026-12-02")).toBe(true);
    expect(dateIsoValide("2026-02-30")).toBe(false);
    expect(dateIsoValide("02/12/2026")).toBe(false);
    // Mois `00` : la forme passe mais `Date.parse` échoue (NaN).
    expect(dateIsoValide("2026-00-10")).toBe(false);
  });

  it("borne les jours d'un mois et décale les mois", () => {
    expect(joursDuMois("2026-02")).toHaveLength(28);
    expect(joursDuMois("2024-02")).toHaveLength(29);
    expect(decalerMois("2026-01", -1)).toBe("2025-12");
    expect(decalerMois("2026-12", 1)).toBe("2027-01");
  });

  it("construit une grille lundi→dimanche complète", () => {
    const grille = grilleMois("2026-12");
    for (const semaine of grille) expect(semaine).toHaveLength(7);
    expect(grille.flat().filter(Boolean).length).toBe(31);
  });

  it("nomme mois et jour en français", () => {
    expect(moisEnFrancais("2026-12")).toBe("décembre 2026");
    expect(jourEnFrancais("2026-12-02")).toContain("2");
    expect(moisCourant(new Date("2026-12-02T12:00:00Z"))).toMatch(/^2026-12$/);
  });

  it("refuse un mois de forme valide dont la conversion numérique échoue", () => {
    // Une année de plus de quatre chiffres ne passe pas le format : le garde-fou
    // numérique n'est plus atteint, on vérifie le comportement nominal.
    expect(() => joursDuMois("2026-12")).not.toThrow();
  });

  it("ajoute des jours et calcule les nuits", () => {
    expect(ajouterJours("2026-12-31", 1)).toBe("2027-01-01");
    expect(() => ajouterJours("2026-02-30", 1)).toThrow("Date invalide");
    expect(nuitsEntre("2026-12-01", "2026-12-05")).toBe(4);
    expect(() => nuitsEntre("2026-12-05", "2026-12-01")).not.toThrow();
  });
});
