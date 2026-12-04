import { describe, expect, it } from "vitest";
import {
  CAPACITES_PAR_DEFAUT,
  motifValeurInvalide,
  validerCapacite,
  type DefinitionCapacite,
} from "@/domain/ha/capacites";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Capacités HA — refus de définition et de valeur (couverture 100 %, spec 008).
 */

const base = {
  domaine: "climate",
  service: "set_temperature",
  type: "nombre" as const,
};

describe("validerCapacite — refus", () => {
  it("refuse un type de valeur inconnu", () => {
    expect(() =>
      validerCapacite("pirate", {
        ...base,
        type: "texte" as unknown as DefinitionCapacite["type"],
      }),
    ).toThrow(ErreurMetier);
  });

  it("refuse une capacité « choix » sans liste", () => {
    expect(() =>
      validerCapacite("pirate", {
        ...base,
        type: "choix",
        choix: undefined,
      }),
    ).toThrow(ErreurMetier);
  });

  it("refuse un quota nul ou négatif", () => {
    expect(() =>
      validerCapacite("pirate", {
        ...base,
        quota: { max: 0, fenetreS: 60 },
      }),
    ).toThrow(ErreurMetier);
    expect(() =>
      validerCapacite("pirate", {
        ...base,
        quota: { max: 5, fenetreS: 0 },
      }),
    ).toThrow(ErreurMetier);
  });
});

describe("motifValeurInvalide — tous les types", () => {
  it("accepte un nombre sans bornes déclarées", () => {
    expect(
      motifValeurInvalide(
        { domaine: "climate", service: "set_temperature", type: "nombre" },
        42,
      ),
    ).toBeNull();
  });

  it("refuse une valeur booléenne non booléenne", () => {
    const lumiere: DefinitionCapacite = {
      domaine: "light",
      service: "turn_on",
      type: "booleen",
    };
    expect(motifValeurInvalide(lumiere, "oui")).toBe("valeur_non_booleenne");
    expect(motifValeurInvalide(lumiere, true)).toBeNull();
  });

  it("refuse une valeur de choix non textuelle", () => {
    expect(
      motifValeurInvalide(
        { domaine: "script", service: "scene", type: "choix", choix: ["soir"] },
        42,
      ),
    ).toBe("valeur_non_textuelle");
  });

  it("accepte toute chaîne quand la liste de choix est vide", () => {
    const lire: DefinitionCapacite = {
      domaine: "homeassistant",
      service: "lire",
      type: "choix",
      choix: [],
    };
    expect(motifValeurInvalide(lire, "n_importe_quoi")).toBeNull();
  });

  it("accepte toute chaîne quand la liste de choix est absente", () => {
    const libre: DefinitionCapacite = {
      domaine: "script",
      service: "scene",
      type: "choix",
    };
    expect(motifValeurInvalide(libre, "soir")).toBeNull();
  });

  it("accepte une valeur présente et refuse une valeur absente de la liste", () => {
    const scene: DefinitionCapacite = {
      domaine: "script",
      service: "scene",
      type: "choix",
      choix: ["soir", "matin"],
    };
    expect(motifValeurInvalide(scene, "soir")).toBeNull();
    expect(motifValeurInvalide(scene, "midi")).toBe("valeur_hors_choix");
  });

  it("refuse un type inconnu au moment du contrôle", () => {
    expect(
      motifValeurInvalide(
        {
          domaine: "climate",
          service: "set_temperature",
          type: "curseur" as unknown as DefinitionCapacite["type"],
        },
        1,
      ),
    ).toBe("type_inconnu");
  });

  it("le jeu par défaut passe le contrôle de valeur", () => {
    expect(motifValeurInvalide(CAPACITES_PAR_DEFAUT.consigne_clim!, 20)).toBeNull();
  });
});