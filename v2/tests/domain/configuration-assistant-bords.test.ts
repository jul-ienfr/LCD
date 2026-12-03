import { describe, expect, it } from "vitest";
import { ErreurMetier } from "@/domain/erreurs";
import {
  CONFIG_ASSISTANT_DEFAUT,
  configurationAssistantDepuisJson,
  serialiserConfigurationAssistant,
  validerConfigurationAssistant,
} from "@/domain/configuration-assistant";

describe("configuration assistant — bords", () => {
  it("lit un JSON partiel en gardant actif par défaut", () => {
    const configuration = configurationAssistantDepuisJson(
      JSON.stringify({ modeleStandard: "  gpt-4o-mini  " }),
    );
    expect(configuration).toEqual({
      actif: true,
      modeleStandard: "gpt-4o-mini",
      modelePremium: "",
    });
    expect(
      configurationAssistantDepuisJson(JSON.stringify({ actif: false })).actif,
    ).toBe(false);
  });

  it("retombe sur les valeurs par défaut pour un JSON invalide", () => {
    expect(configurationAssistantDepuisJson("{")).toEqual(
      CONFIG_ASSISTANT_DEFAUT,
    );
  });

  it("refuse un modèle premium invalide", () => {
    expect(() =>
      validerConfigurationAssistant({
        actif: true,
        modeleStandard: "",
        modelePremium: "modèle avec espaces",
      }),
    ).toThrow(ErreurMetier);
  });

  it("sérialise une configuration", () => {
    const configuration = {
      actif: true,
      modeleStandard: "gpt-4o",
      modelePremium: "gpt-4o-mini",
    };
    expect(serialiserConfigurationAssistant(configuration)).toBe(
      JSON.stringify(configuration),
    );
  });
});
