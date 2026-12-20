import { describe, expect, it } from "vitest";
import { rappelAvisNecessaire } from "@/domain/demande-avis";

describe("rappel d'avis J+7", () => {
  it("rappelle une invitation encore sans réponse", () => {
    expect(
      rappelAvisNecessaire({ statut: "invite", rappelEnvoyeLe: null }),
    ).toBe(true);
  });

  it("ne rappelle jamais un avis reçu, publié ou masqué", () => {
    expect(rappelAvisNecessaire({ statut: "recu", rappelEnvoyeLe: null })).toBe(
      false,
    );
    expect(
      rappelAvisNecessaire({ statut: "publie", rappelEnvoyeLe: null }),
    ).toBe(false);
    expect(
      rappelAvisNecessaire({ statut: "masque", rappelEnvoyeLe: null }),
    ).toBe(false);
  });

  it("n'envoie qu'un seul rappel", () => {
    expect(
      rappelAvisNecessaire({
        statut: "invite",
        rappelEnvoyeLe: "2026-12-06T10:00:00.000Z",
      }),
    ).toBe(false);
  });

  it("ignore l'absence d'invitation", () => {
    expect(rappelAvisNecessaire(null)).toBe(false);
  });
});
