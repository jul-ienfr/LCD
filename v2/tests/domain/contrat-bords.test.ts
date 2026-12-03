import { describe, expect, it } from "vitest";
import { construireContrat } from "@/domain/contrat";

/**
 * Contrat — branches de bord : noms d'hôte et de logement vides
 * (couverture 100 %).
 */
const base = {
  refReservation: "resa-1",
  hoteNom: "LCD Conciergerie",
  logementNom: "Santa Severa",
  debut: "2026-12-01",
  fin: "2026-12-05",
  voyageurs: 2,
  montantCentimes: 50_000,
};

describe("contrat : bords", () => {
  it("applique des noms de repli quand l'hôte et le logement sont vides", () => {
    const contrat = construireContrat({
      ...base,
      hoteNom: "   ",
      logementNom: "   ",
    });
    expect(contrat.hote.nom).toBe("Hôte");
    expect(contrat.logement.nom).toBe("Logement");
  });
});
