import { describe, expect, it } from "vitest";
import {
  deciderDroit,
  droitsEffectifs,
  droitsParDefaut,
  fenetreDuSejour,
  type DroitHa,
} from "@/domain/ha/droits";
import { chargerCapacites, CAPACITES_PAR_DEFAUT } from "@/domain/ha/capacites";

/**
 * Droits HA — refus et fenêtre d'affichage (couverture 100 %, spec 008).
 */

const CAPACITES = chargerCapacites(CAPACITES_PAR_DEFAUT);
const MAINTENANT = "2026-12-12T12:00:00.000Z";
const SEJOUR = {
  reservation: { debut: "2026-12-10", fin: "2026-12-17", statut: "confirmee" },
};

function droit(over: Partial<DroitHa> = {}): DroitHa {
  return {
    profil: "voyageur",
    niveau: "action",
    capacite: "consigne_clim",
    cible: "clim_salon",
    ...over,
  };
}

describe("deciderDroit — refus", () => {
  it("refuse une capacité inconnue", () => {
    const decision = deciderDroit({
      profil: "gestionnaire",
      capacite: "inconnue",
      cible: "clim_salon",
      maintenant: MAINTENANT,
      droits: [droit()],
      definition: undefined,
      sejour: null,
    });
    expect(decision).toMatchObject({ autorise: false, motif: "capacite_inconnue" });
  });

  it("refuse un profil sans droit sur la cible", () => {
    const decision = deciderDroit({
      profil: "proprietaire",
      capacite: "ouvrir_porte",
      cible: "hall",
      maintenant: MAINTENANT,
      droits: [droit({ profil: "proprietaire", capacite: "ouvrir_porte", cible: "hall", niveau: "lecture" })],
      definition: CAPACITES.get("ouvrir_porte"),
      sejour: null,
    });
    expect(decision).toMatchObject({ autorise: false, motif: "non_autorise" });
  });

  it("refuse une action quand le droit n'est qu'en lecture", () => {
    const decision = deciderDroit({
      profil: "proprietaire",
      capacite: "consigne_clim",
      cible: "clim_salon",
      maintenant: MAINTENANT,
      droits: [droit({ profil: "proprietaire", niveau: "lecture" })],
      definition: CAPACITES.get("consigne_clim"),
      sejour: null,
    });
    expect(decision).toMatchObject({ autorise: false, motif: "non_autorise" });
    expect(decision.explication).toContain("lecture seule");
  });

  it("refuse un voyageur sans séjour rattaché", () => {
    const decision = deciderDroit({
      profil: "voyageur",
      capacite: "consigne_clim",
      cible: "clim_salon",
      maintenant: MAINTENANT,
      droits: [droit()],
      definition: CAPACITES.get("consigne_clim"),
      sejour: null,
    });
    expect(decision).toMatchObject({ autorise: false, motif: "non_autorise" });
  });

  it("refuse un voyageur hors fenêtre avec l'explication de fenêtre", () => {
    const decision = deciderDroit({
      profil: "voyageur",
      capacite: "consigne_clim",
      cible: "clim_salon",
      maintenant: "2026-12-20T12:00:00.000Z",
      droits: [droit()],
      definition: CAPACITES.get("consigne_clim"),
      sejour: SEJOUR,
    });
    expect(decision).toMatchObject({ autorise: false, motif: "hors_fenetre" });
    expect(decision.explication).toContain("Hors du séjour");
  });

  it("refuse un voyageur sur séjour annulé avec un motif dédié", () => {
    const decision = deciderDroit({
      profil: "voyageur",
      capacite: "consigne_clim",
      cible: "clim_salon",
      maintenant: MAINTENANT,
      droits: [droit()],
      definition: CAPACITES.get("consigne_clim"),
      sejour: {
        reservation: { debut: "2026-12-10", fin: "2026-12-17", statut: "annulee" },
      },
    });
    expect(decision).toMatchObject({ autorise: false, motif: "annulee" });
    expect(decision.explication).toContain("Séjour annulee");
  });

  it("autorise un voyageur en lecture hors fenêtre (FR-004)", () => {
    const decision = deciderDroit({
      profil: "voyageur",
      capacite: "lire_etat",
      cible: "clim_salon",
      maintenant: "2026-12-20T12:00:00.000Z",
      droits: [droit({ niveau: "lecture", capacite: "lire_etat" })],
      definition: CAPACITES.get("lire_etat"),
      sejour: SEJOUR,
    });
    expect(decision).toMatchObject({ autorise: true, motif: "ok" });
  });
});

describe("bornesEffectives", () => {
  it("n'élargit jamais les bornes du droit au-delà de la capacité", () => {
    const decision = deciderDroit({
      profil: "proprietaire",
      capacite: "consigne_clim",
      cible: "clim_salon",
      maintenant: MAINTENANT,
      droits: [droit({ profil: "proprietaire", limites: { min: 10, max: 40 } })],
      definition: CAPACITES.get("consigne_clim"),
      sejour: null,
    });
    // Capacité 16–30 ; droit 10–40 → résultat 16–30.
    expect(decision.bornes).toEqual({ min: 16, max: 30 });
  });

  it("garde la seule borne fournie d'un côté", () => {
    const decision = deciderDroit({
      profil: "proprietaire",
      capacite: "consigne_clim",
      cible: "clim_salon",
      maintenant: MAINTENANT,
      droits: [droit({ profil: "proprietaire", limites: { max: 22 } })],
      definition: CAPACITES.get("consigne_clim"),
      sejour: null,
    });
    expect(decision.bornes).toEqual({ min: 16, max: 22 });
  });

  it("prend la borne basse du droit quand la capacité n'en pose pas", () => {
    const decision = deciderDroit({
      profil: "gestionnaire",
      capacite: "reglage_libre",
      cible: "clim_salon",
      maintenant: MAINTENANT,
      droits: [
        droit({
          profil: "gestionnaire",
          capacite: "reglage_libre",
          limites: { min: 18 },
        }),
      ],
      definition: { domaine: "climate", service: "set_temperature", type: "nombre" },
      sejour: null,
    });
    expect(decision.bornes).toEqual({ min: 18 });
  });

  it("prend la borne haute du droit quand la capacité n'en pose pas", () => {
    const decision = deciderDroit({
      profil: "gestionnaire",
      capacite: "reglage_libre",
      cible: "clim_salon",
      maintenant: MAINTENANT,
      droits: [
        droit({
          profil: "gestionnaire",
          capacite: "reglage_libre",
          limites: { max: 24 },
        }),
      ],
      definition: { domaine: "climate", service: "set_temperature", type: "nombre" },
      sejour: null,
    });
    expect(decision.bornes).toEqual({ max: 24 });
  });

  it("traite une capacité sans niveau déclaré comme une action", () => {
    const decision = deciderDroit({
      profil: "gestionnaire",
      capacite: "reglage_libre",
      cible: "clim_salon",
      maintenant: MAINTENANT,
      droits: [
        droit({
          profil: "gestionnaire",
          capacite: "reglage_libre",
          niveau: "lecture",
        }),
      ],
      definition: { domaine: "climate", service: "set_temperature", type: "nombre" },
      sejour: null,
    });
    expect(decision).toMatchObject({ autorise: false, motif: "non_autorise" });
  });

  it("autorise un voyageur en action dans sa fenêtre", () => {
    const decision = deciderDroit({
      profil: "voyageur",
      capacite: "consigne_clim",
      cible: "clim_salon",
      maintenant: MAINTENANT,
      droits: [droit()],
      definition: CAPACITES.get("consigne_clim"),
      sejour: SEJOUR,
    });
    expect(decision).toMatchObject({ autorise: true, motif: "ok" });
  });
});

describe("droitsEffectifs", () => {
  it("ignore les droits explicites d'un autre profil", () => {
    const fusion = droitsEffectifs(
      [
        {
          profil: "gestionnaire",
          niveau: "action",
          capacite: "scenario",
          cible: "scene_noel",
        },
      ],
      droitsParDefaut("log-1"),
      "voyageur",
    );
    expect(
      fusion.some((d) => d.cible === "scene_noel"),
    ).toBe(false);
  });
});

describe("fenetreDuSejour", () => {
  it("calcule la fenêtre pour l'affichage", () => {
    const fenetre = fenetreDuSejour(SEJOUR);
    expect(fenetre).toMatchObject({
      valideDe: "2026-12-10T15:00:00.000Z",
      valideA: "2026-12-17T11:00:00.000Z",
      motif: "normale",
    });
  });
});