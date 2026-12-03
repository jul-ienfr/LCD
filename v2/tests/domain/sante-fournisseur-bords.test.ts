import { describe, expect, it } from "vitest";
import { evaluerSanteSync } from "@/domain/sante-fournisseur";

describe("santé fournisseur — horloge par défaut", () => {
  it("utilise l'instant courant quand `maintenant` est omis", () => {
    const resultat = evaluerSanteSync({
      derniereSync: new Date(),
      dernierStatut: "ok",
      intervalleMinutes: 0,
    });
    expect(resultat.etat).toBe("ok");
    expect(resultat.ageMinutes).toBe(0);
    expect(resultat.seuilMinutes).toBe(5);
  });
});
