/**
 * Matrice des profils HA (spec 008, T013 / SC-002).
 *
 * Quatre profils × cinq capacités d'action, avec les deux refus qui comptent :
 * un profil n'a jamais une capacité qu'il ne devrait pas, et une cible hors de
 * son périmètre est refusée même s'il possède la capacité ailleurs.
 */

import { describe, expect, it } from "vitest";

import { chargerCapacites, CAPACITES_PAR_DEFAUT } from "@/domain/ha/capacites";
import {
  deciderDroit,
  droitsEffectifs,
  droitsParDefaut,
  profilEffectif,
  type DroitHa,
  type ProfilHa,
} from "@/domain/ha/droits";

const LOGEMENT = "log-1";
const CAPACITES = chargerCapacites(CAPACITES_PAR_DEFAUT);
const ACTIONS = [
  "consigne_clim",
  "consigne_chauffage",
  "lumieres",
  "ouvrir_porte",
  "scenario",
] as const;

const SEJOUR = {
  reservation: {
    debut: "2026-12-10",
    fin: "2026-12-14",
    statut: "confirmee",
  },
  logement: { checkinHeure: "15:00", checkoutHeure: "11:00" },
};

function droitsDuProfil(profil: ProfilHa): DroitHa[] {
  // L'administrateur hérite de la matrice du gestionnaire ; c'est la règle du
  // dépôt, testée ici au niveau du domaine.
  const base = profilEffectif(profil);
  return droitsEffectifs([], droitsParDefaut(LOGEMENT), base).map((droit) => ({
    ...droit,
    profil,
  }));
}

function decide(
  profil: ProfilHa,
  capacite: string,
  options: {
    cible?: string;
    maintenant?: string;
    sejour?: typeof SEJOUR | null;
  } = {},
) {
  return deciderDroit({
    profil,
    capacite,
    cible: options.cible ?? "clim_salon",
    maintenant: options.maintenant ?? "2026-12-11T12:00:00.000Z",
    droits: droitsDuProfil(profil),
    definition: CAPACITES.get(capacite),
    sejour:
      options.sejour === undefined
        ? profil === "voyageur"
          ? SEJOUR
          : null
        : options.sejour,
  });
}

describe("matrice 4 profils × 5 capacités", () => {
  it("l'administrateur peut les cinq actions", () => {
    for (const capacite of ACTIONS) {
      expect(decide("admin", capacite).autorise, capacite).toBe(true);
    }
  });

  it("le gestionnaire peut les cinq actions", () => {
    for (const capacite of ACTIONS) {
      expect(decide("gestionnaire", capacite).autorise, capacite).toBe(true);
    }
  });

  it("le propriétaire règle les consignes bornées, jamais le reste", () => {
    expect(decide("proprietaire", "consigne_clim").autorise).toBe(true);
    expect(decide("proprietaire", "consigne_chauffage").autorise).toBe(true);
    expect(decide("proprietaire", "lumieres").motif).toBe("non_autorise");
    expect(decide("proprietaire", "ouvrir_porte").motif).toBe("non_autorise");
    expect(decide("proprietaire", "scenario").motif).toBe("non_autorise");

    // Les bornes du droit restreignent celles de la capacité : 18–24 au lieu
    // de 16–30, sans jamais les élargir.
    expect(decide("proprietaire", "consigne_clim").bornes).toEqual({
      min: 18,
      max: 24,
    });
    expect(decide("proprietaire", "consigne_chauffage").bornes).toEqual({
      min: 16,
      max: 21,
    });
  });

  it("le voyageur peut les cinq actions pendant la fenêtre", () => {
    for (const capacite of ACTIONS) {
      expect(decide("voyageur", capacite).autorise, capacite).toBe(true);
    }
  });

  it("le voyageur n'a aucune action hors fenêtre, mais garde la lecture", () => {
    for (const capacite of ACTIONS) {
      const decision = decide("voyageur", capacite, {
        maintenant: "2026-12-09T12:00:00.000Z",
      });
      expect(decision.autorise, capacite).toBe(false);
      expect(decision.motif).toBe("hors_fenetre");
    }
    expect(
      decide("voyageur", "lire_etat", {
        maintenant: "2026-12-09T12:00:00.000Z",
      }).autorise,
    ).toBe(true);
  });

  it("le voyageur est refusé sans séjour rattaché", () => {
    const decision = decide("voyageur", "consigne_clim", { sejour: null });
    expect(decision.autorise).toBe(false);
    expect(decision.motif).toBe("non_autorise");
  });

  it("une cible hors périmètre est refusée pour les quatre profils", () => {
    for (const profil of ["admin", "gestionnaire", "proprietaire", "voyageur"] as const) {
      const decision = decide(profil, "consigne_clim", { cible: "clim_chambre" });
      expect(decision.autorise, profil).toBe(false);
      expect(decision.motif, profil).toBe("non_autorise");
    }
  });
});
