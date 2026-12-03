import { describe, expect, it } from "vitest";
import { LireDesignSite, ChoisirDesignSite } from "@/application/use-cases/design-site";
import type { ParametresSiteRepository } from "@/application/ports/parametres-site-repository";
import { DESIGN_DEFAUT } from "@/lib/themes";

/**
 * Design du site — cas limites (couverture 100 %, FR-030) : lecture en erreur
 * (base indisponible) repliée sur le design par défaut.
 */

describe("LireDesignSite — cas limites", () => {
  it("replie sur le design par défaut quand la lecture lève", async () => {
    const repo: ParametresSiteRepository = {
      lire: async () => {
        throw new Error("base indisponible");
      },
      ecrire: async () => {},
    };

    const design = await new LireDesignSite(repo).executer();
    expect(design.id).toBe(DESIGN_DEFAUT);
  });
});

describe("ChoisirDesignSite — cas limites", () => {
  it("affiche « (vide) » quand l'identifiant de design est vide", async () => {
    const repo: ParametresSiteRepository = {
      lire: async () => null,
      ecrire: async () => {},
    };

    await expect(new ChoisirDesignSite(repo).executer("")).rejects.toMatchObject({
      code: "DESIGN_INVALIDE",
      message: "Design inconnu : (vide).",
    });
  });
});
