import { describe, expect, it } from "vitest";
import {
  accesManuel,
  fenetreAcces,
  genererCodeAcces,
} from "@/domain/acces-serrure";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Accès serrure — branches de bord (couverture 100 %).
 */
describe("acces-serrure : bords", () => {
  it("ne produit jamais un code entièrement nul, même dégradé", () => {
    // La règle « pas de répétition immédiate » rend `000000` impossible : un
    // générateur bloqué sur zéro est décalé au-delà de 100 tirages.
    const code = genererCodeAcces(() => 0);
    expect(code).toBe("034567");
    expect(code).not.toMatch(/^0+$/);
  });

  it("refuse une fenêtre manuelle incohérente (départ avant arrivée)", () => {
    expect(() =>
      accesManuel("1234", {
        id: "acces-1",
        logementId: "logement-1",
        reservationId: null,
        fenetre: {
          valideDe: "2026-06-10T15:00:00.000Z",
          valideA: "2026-06-10T11:00:00.000Z",
        },
        creeLe: "2026-06-01T09:00:00.000Z",
      }),
    ).toThrow(ErreurMetier);
  });

  it("produit bien une fenêtre valide par défaut (garde-fou de la branche)", () => {
    expect(fenetreAcces({ arrivee: "2026-06-10", depart: "2026-06-12" })).toEqual(
      {
        valideDe: "2026-06-10T15:00:00.000Z",
        valideA: "2026-06-12T11:00:00.000Z",
      },
    );
  });
});
