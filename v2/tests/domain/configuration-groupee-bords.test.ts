import { describe, expect, it } from "vitest";
import {
  appliquerReglages,
  calculerDiffConfig,
  validerChangementConfig,
} from "@/domain/configuration-groupee";
import { ErreurMetier } from "@/domain/erreurs";

describe("validerChangementConfig — bords", () => {
  it("refuse un buffer hors bornes", () => {
    expect(() => validerChangementConfig({ bufferJours: 8 })).toThrow(
      ErreurMetier,
    );
    expect(() => validerChangementConfig({ bufferJours: -1 })).toThrow(
      /buffer/i,
    );
  });

  it("refuse une stratégie de prix inconnue", () => {
    expect(() =>
      validerChangementConfig({ strategiePrix: "inconnue" }),
    ).toThrow(/stratégie/i);
  });

  it("refuse un changement vide", () => {
    expect(() => validerChangementConfig({})).toThrow(/au moins un réglage/i);
  });

  it("ignore les champs explicitement nuls", () => {
    expect(
      validerChangementConfig({ bufferJours: null, cutoffJours: 3 }),
    ).toEqual({ cutoffJours: 3 });
  });
});

describe("appliquerReglages / calculerDiffConfig", () => {
  it("conserve les valeurs actuelles quand le changement est partiel", () => {
    expect(
      appliquerReglages(
        { bufferJours: 1, cutoffJours: 2, strategiePrix: "revenu" },
        { strategiePrix: "equilibre" },
      ),
    ).toEqual({ bufferJours: 1, cutoffJours: 2, strategiePrix: "equilibre" });
  });

  it("marque modifié quand un réglage change et non modifié sinon", () => {
    const lignes = calculerDiffConfig(
      [
        {
          logementId: "log-1",
          nom: "Studio",
          bufferJours: 0,
          cutoffJours: 0,
          strategiePrix: "equilibre",
        },
        {
          logementId: "log-2",
          nom: "Maison",
          bufferJours: 2,
          cutoffJours: 5,
          strategiePrix: "revenu",
        },
      ],
      { bufferJours: 1, cutoffJours: 5, strategiePrix: "revenu" },
    );
    expect(lignes.map((ligne) => ligne.modifie)).toEqual([true, true]);
    expect(lignes[0]?.apres.bufferJours).toBe(1);
  });
});
