import { describe, expect, it } from "vitest";
import {
  dateNaissanceValide,
  emailFicheValide,
  fichePoliceValide,
} from "@/domain/fiche-police";

/**
 * Fiche de police — branches de bord (couverture 100 %).
 */
function fiche(overrides: Record<string, string | null> = {}) {
  return {
    nom: "Dupont",
    prenoms: "Marie",
    nationalite: "Française",
    dateNaissance: "1990-04-12",
    lieuNaissance: "Lyon",
    domicile: "12 rue des Fleurs, 69003 Lyon",
    telephone: "0612345678",
    email: "",
    ...overrides,
  };
}

describe("fiche-police : bords", () => {
  it("refuse une date de naissance de forme correcte mais impossible", () => {
    const aujourdHui = new Date("2026-10-25T12:00:00Z");
    // 2026-02-31 a la bonne forme mais n'existe pas : le contrôle d'aller-
    // retour ISO le rejette.
    expect(dateNaissanceValide("2021-02-31", aujourdHui)).toBe(false);
    // 2021-13-01 a la bonne forme mais un mois impossible : `Date` renvoie une
    // date invalide (NaN).
    expect(dateNaissanceValide("2021-13-01", aujourdHui)).toBe(false);
  });

  it("accepte un email absent et refuse un email sans domaine exploitable", () => {
    expect(emailFicheValide("")).toBe(true);
    expect(emailFicheValide("   ")).toBe(true);
    expect(emailFicheValide("marie@")).toBe(false);
  });

  it("accepte une fiche sans email (null)", () => {
    expect(fichePoliceValide(fiche({ email: null }))).toBe(true);
  });
});
