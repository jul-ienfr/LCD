import { describe, expect, it } from "vitest";
import {
  normaliserApparence,
  normaliserIdentite,
} from "@/domain/apparence/validation";

/**
 * Validation d'apparence — cas de bord (couverture 100 %, FR-030).
 */

describe("normaliserApparence — entrées de bord", () => {
  it("retombe sur les valeurs par défaut pour une valeur non objet", () => {
    const depuisNull = normaliserApparence(null);
    expect(depuisNull.identite.nom).toBeTruthy();
    expect(depuisNull.accent).toBeNull();

    const depuisTexte = normaliserApparence("pas un objet");
    expect(depuisTexte.identite.nom).toBeTruthy();
  });

  it("lit le nom racine quand l'objet identite est absent", () => {
    const apparence = normaliserApparence({
      themeId: "ocean",
      nom: "Maison Test",
    });
    expect(apparence.identite.nom).toBe("Maison Test");
  });

  it("ignore un accent invalide fourni à la racine", () => {
    const apparence = normaliserApparence({ accent: "pas-une-couleur" });
    expect(apparence.accent).toBeNull();
  });
});

describe("normaliserIdentite — nom hors limite", () => {
  it("rejette un nom trop long et garde le nom de secours", () => {
    const identite = normaliserIdentite({ nom: "x".repeat(61) });
    expect(identite.nom).not.toBe("x".repeat(61));
    expect(identite.nom.length).toBeGreaterThan(0);
  });

  it("accepte un nom à la limite de 60 caractères", () => {
    const nom = "x".repeat(60);
    expect(normaliserIdentite({ nom }).nom).toBe(nom);
  });
});
