import { describe, expect, it } from "vitest";
import { calculerTotalFraisCanal, type FraisCanal } from "@/domain/frais-canal";

describe("frais canal — détail", () => {
  it("n'ajoute au détail que les frais au montant strictement positif", () => {
    const frais: FraisCanal[] = [
      {
        canal: null,
        type: "menage",
        mode: "fixe",
        valeur: 0,
        libelle: "Ménage offert",
        actif: true,
      },
      {
        canal: null,
        type: "service",
        mode: "pourcentage",
        valeur: 10,
        libelle: "Service",
        actif: true,
      },
    ];
    const resultat = calculerTotalFraisCanal(frais, "airbnb", 50_000, 3);
    expect(resultat.totalCentimes).toBe(5_000);
    expect(resultat.detail).toEqual([
      { type: "service", montantCentimes: 5_000 },
    ]);
  });
});
