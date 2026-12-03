import { describe, expect, it } from "vitest";
import {
  enReprise,
  exigerTransitionPreuve,
  statutPreuve,
} from "@/domain/preuve-intervention";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Preuve d'intervention — motifs de refus (couverture 100 %, FR-030).
 */

describe("raisonTransition — chemins d'erreur", () => {
  it("explique chaque refus de transition", () => {
    const cas: Array<[Parameters<typeof exigerTransitionPreuve>[0], Parameters<typeof exigerTransitionPreuve>[1], string]> = [
      ["validee", "soumise", "déjà validée"],
      ["soumise", "soumise", "déjà en attente"],
      ["refusee", "refusee", "déjà enregistrée"],
      ["a_soumettre", "refusee", "ne peut pas être refusée"],
      ["a_soumettre", "validee", "ne peut pas être validée"],
      ["refusee", "validee", "doit être resoumise"],
      ["soumise", "a_soumettre", "impossible"],
    ];
    for (const [de, vers, extrait] of cas) {
      expect(() => exigerTransitionPreuve(de, vers)).toThrow(extrait);
    }
  });

  it("laisse passer une transition autorisée", () => {
    expect(() => exigerTransitionPreuve("soumise", "validee")).not.toThrow();
    expect(() => exigerTransitionPreuve("refusee", "soumise")).not.toThrow();
  });
});

describe("statutPreuve et enReprise", () => {
  it("retombe sur « à soumettre » pour une valeur inconnue", () => {
    expect(statutPreuve("inconnu")).toBe("a_soumettre");
    expect(statutPreuve(undefined)).toBe("a_soumettre");
    expect(statutPreuve("soumise")).toBe("soumise");
    expect(enReprise("refusee")).toBe(true);
    expect(enReprise("soumise")).toBe(false);
  });
});
