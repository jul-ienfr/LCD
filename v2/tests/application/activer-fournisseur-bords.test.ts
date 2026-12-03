import { describe, expect, it } from "vitest";
import { ActiverFournisseur } from "@/application/use-cases/activer-fournisseur";
import type { FournisseurRepository } from "@/application/ports/fournisseur-repository";
import { FournisseurRepositoryMemoire } from "../helpers/fournisseur-repository-memoire";

/**
 * Activation fournisseur — cas limites (couverture 100 %, FR-030) : liste des
 * logements indisponible (aucune affectation connue), désactivation acceptée.
 */

describe("ActiverFournisseur — cas limites", () => {
  it("désactive quand la liste des logements est indisponible", async () => {
    const partiel = {
      listerLogementsAvecFournisseur: async () => null,
      definirActivation: (code: string, actif: boolean, acteur: string) =>
        (new FournisseurRepositoryMemoire() as unknown as FournisseurRepository).definirActivation(
          code as never,
          actif,
          acteur,
        ),
    } as unknown as FournisseurRepository;

    const code = await new ActiverFournisseur(partiel).executer({
      code: "beds24",
      actif: false,
      acteur: "contact@example.com",
    });

    expect(code).toBe("beds24");
  });
});
