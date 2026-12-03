import { describe, expect, it } from "vitest";
import { validerMenage } from "@/domain/menage";

/**
 * Ménage — branches de bord (couverture 100 %).
 */
describe("menage : bords", () => {
  it("prend une note vide par défaut quand aucune n'est fournie", () => {
    const menage = validerMenage({ date: "2026-10-25" });
    expect(menage.notes).toBe("");
    expect(menage.taches.length).toBeGreaterThan(0);
  });
});
