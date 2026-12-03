import { describe, expect, it } from "vitest";
import {
  moisCourant,
  moisEnFrancais,
  jourEnFrancais,
  ajouterJours,
  nuitsEntre,
} from "@/domain/calendrier";

/**
 * Calendrier — helpers (couverture 100 %, FR-030).
 */

describe("calendrier — helpers", () => {
  it("rend le mois courant d'une date donnée", () => {
    expect(moisCourant(new Date("2027-03-15T12:00:00Z"))).toMatch(
      /^2027-0[23]$/,
    );
  });

  it("nomme un mois en français", () => {
    expect(moisEnFrancais("2027-01")).toBe("janvier 2027");
  });

  it("refuse un mois impossible dans les helpers", () => {
    expect(() => moisEnFrancais("2027-13")).toThrow();
  });

  it("nomme un jour en français", () => {
    expect(jourEnFrancais("2027-01-04")).toContain("4");
  });

  it("refuse une date invalide à l'ajout de jours", () => {
    expect(() => ajouterJours("pas-une-date", 1)).toThrow("Date invalide");
    expect(ajouterJours("2027-01-31", 1)).toBe("2027-02-01");
  });

  it("refuse des dates invalides au calcul de nuits", () => {
    expect(() => nuitsEntre("2027-01-01", "pas-une-date")).toThrow(
      "Dates invalides",
    );
    expect(nuitsEntre("2027-01-01", "2027-01-04")).toBe(3);
  });
});