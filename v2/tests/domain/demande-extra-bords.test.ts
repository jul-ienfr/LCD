import { describe, expect, it } from "vitest";
import { refDemandeExtra } from "@/domain/demande-extra";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Demande d'extra — branche de bord : réservation vide (couverture 100 %).
 */
describe("demande-extra : bords", () => {
  it("refuse une référence d'extra sans réservation", () => {
    expect(() => refDemandeExtra("   ", "transfert")).toThrow(ErreurMetier);
    expect(() => refDemandeExtra("", "transfert")).toThrow(
      "La réservation est obligatoire pour une référence d'extra.",
    );
  });
});
