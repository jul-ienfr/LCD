import { describe, expect, it } from "vitest";
import { validerQuestionnaire } from "@/domain/questionnaire";

describe("questionnaire — commentaire facultatif", () => {
  it("accepte un commentaire absent et renvoie une chaîne vide", () => {
    const resultat = validerQuestionnaire({
      notes: {
        accueil: 4,
        proprete: 4,
        equipement: 4,
        literie: 4,
        communication: 4,
      },
    });
    expect(resultat.commentaire).toBe("");
  });

  it("nettoie un commentaire fourni", () => {
    const resultat = validerQuestionnaire({
      notes: {
        accueil: 5,
        proprete: 5,
        equipement: 5,
        literie: 5,
        communication: 5,
      },
      commentaire: "  Parfait  ",
    });
    expect(resultat.commentaire).toBe("Parfait");
  });
});
