import { describe, expect, it } from "vitest";
import {
  avancementFormation,
  avancementGlobal,
  MODULES_FORMATION,
  moduleParCode,
  validerProgression,
} from "@/domain/formation";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Formation — branches de bord (couverture 100 %).
 */
describe("formation : bords", () => {
  it("gère un module sans étape (avancement nul, jamais terminé)", () => {
    const vide = { code: "vide", titre: "Vide", description: "", etapes: [] };
    expect(avancementFormation(vide, [])).toEqual({
      faites: 0,
      total: 0,
      pourcentage: 0,
      termine: false,
    });
  });

  it("renvoie 0 % quand aucune étape n'existe au global", () => {
    // En pratique aucun module vide n'existe, mais le garde-fou protège le
    // calcul d'un total nul si le référentiel devenait vide.
    expect(avancementGlobal([])).toEqual({
      faites: 0,
      total: MODULES_FORMATION.reduce(
        (total, moduleFormation) => total + moduleFormation.etapes.length,
        0,
      ),
      pourcentage: 0,
    });
  });

  it("lève pour un module inconnu", () => {
    expect(() =>
      validerProgression({ moduleCode: "inconnu", etapesFaites: [] }),
    ).toThrow(ErreurMetier);
  });

  it("retourne le module et les étapes connues pour un module valide", () => {
    const { module, etapesFaites } = validerProgression({
      moduleCode: "accueil",
      etapesFaites: ["guide", "inconnue"],
    });
    expect(module).toBe(moduleParCode("accueil"));
    expect(etapesFaites).toEqual(["guide"]);
  });
});
