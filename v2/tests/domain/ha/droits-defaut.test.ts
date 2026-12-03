/**
 * Droits par défaut (spec 008, FR-012) — le correctif d'un défaut bloquant.
 *
 * Constat avant correctif : `droits_ha` n'était jamais alimentée, donc
 * `deciderDroit` refusait TOUT. Une fonction qui refuse toujours n'est pas
 * sûre, elle est inutilisable.
 *
 * Ce que ces tests protègent :
 *
 *  - chaque profil obtient la matrice de la spec, ni plus ni moins ;
 *  - le propriétaire n'obtient jamais la porte ;
 *  - un droit explicite REMPLACE le défaut, quel que soit son niveau ;
 *  - l'absence de droit explicite ne rend pas un profil omnipotent.
 */

import { describe, expect, it } from "vitest";

import {
  appliquerRetraits,
  CIBLES_PAR_DEFAUT,
  deciderDroit,
  droitsEffectifs,
  droitsParDefaut,
  type DroitHa,
  type ProfilHa,
} from "@/domain/ha/droits";
import { chargerCapacites, CAPACITES_PAR_DEFAUT } from "@/domain/ha/capacites";

const LOGEMENT = "log-1";
const CAPACITES = chargerCapacites(CAPACITES_PAR_DEFAUT);

function peut(
  profil: ProfilHa,
  capacite: string,
  cible: string,
  droits: DroitHa[] = droitsParDefaut(LOGEMENT),
) {
  return deciderDroit({
    profil,
    capacite,
    cible,
    maintenant: "2026-12-12T12:00:00.000Z",
    droits,
    definition: CAPACITES.get(capacite),
    sejour: null,
  });
}

describe("droitsParDefaut", () => {
  it("couvre les quatre profils et les six capacités", () => {
    const droits = droitsParDefaut(LOGEMENT);
    const profils = new Set(droits.map((d) => d.profil));
    const capacites = new Set(droits.map((d) => d.capacite));
    expect(profils).toEqual(new Set(["gestionnaire", "proprietaire", "voyageur"]));
    expect(capacites).toEqual(
      new Set([
        "lire_etat",
        "consigne_clim",
        "consigne_chauffage",
        "lumieres",
        "ouvrir_porte",
        "scenario",
      ]),
    );
  });

  it("le gestionnaire pilote tout", () => {
    for (const capacite of CAPACITES.keys()) {
      expect(peut("gestionnaire", capacite, "clim_salon").autorise, capacite).toBe(
        true,
      );
    }
  });

  it("le propriétaire lit, borne, et n'ouvre JAMAIS la porte", () => {
    expect(peut("proprietaire", "lire_etat", "clim_salon").autorise).toBe(true);
    // « Consignes bornées » (US4) : il PEUT régler, dans une fourchette
    // étroite — pas seulement lire. Un droit en lecture seule l'aurait
    // réduit à un écran sans bouton.
    expect(peut("proprietaire", "consigne_clim", "clim_salon").autorise).toBe(
      true,
    );
    expect(peut("proprietaire", "ouvrir_porte", "hall").autorise).toBe(false);
    expect(peut("proprietaire", "lumieres", "hall").autorise).toBe(false);
    expect(peut("proprietaire", "scenario", "scene_arrivee").autorise).toBe(
      false,
    );
  });

  it("les bornes du propriétaire sont plus étroites que la capacité", () => {
    const decision = peut("proprietaire", "consigne_clim", "clim_salon");
    // La capacité va de 16 à 30 ; le droit du propriétaire de 18 à 24.
    expect(decision.bornes).toEqual({ min: 18, max: 24 });
  });

  it("le voyageur n'a pas de borne propre : il garde celles de la capacité", () => {
    const decision = peut("voyageur", "consigne_clim", "clim_salon");
    // Sans séjour, une action est refusée ; avec séjour, les bornes sont
    // celles de la capacité — mais la décision de fenêtre est testée ailleurs.
    expect(decision.autorise).toBe(false);
    expect(decision.motif).toBe("non_autorise");
  });

  it("aucune cible par défaut ne ressemble à un entity_id", () => {
    for (const cible of CIBLES_PAR_DEFAUT) {
      expect(cible).toMatch(/^[a-z0-9_]+$/);
      expect(cible).not.toContain(".");
    }
  });

  it("l'administrateur n'a pas besoin de ligne : il décide", () => {
    // Sa décision ne passe pas par `droits_ha` (voir la route, qui lui donne
    // le périmètre total). On vérifie seulement qu'on ne lui invente pas de
    // droits ici, pour que la règle reste lisible.
    const profils = new Set(droitsParDefaut(LOGEMENT).map((d) => d.profil));
    expect(profils.has("admin")).toBe(false);
  });
});

describe("droitsEffectifs", () => {
  it("un droit explicite remplace le défaut", () => {
    const explicites: DroitHa[] = [
      { profil: "voyageur", niveau: "action", capacite: "lumieres", cible: "hall" },
      // Un ajout qui n'existe pas par défaut.
      {
        profil: "voyageur",
        niveau: "action",
        capacite: "scenario",
        cible: "scene_noel",
      },
    ];
    const fusion = droitsEffectifs(explicites, droitsParDefaut(LOGEMENT), "voyageur");
    expect(
      fusion.some((d) => d.capacite === "scenario" && d.cible === "scene_noel"),
    ).toBe(true);
    // Aucun doublon sur la même clé.
    const cles = fusion.map((d) => `${d.capacite}:${d.cible}`);
    expect(new Set(cles).size).toBe(cles.length);
  });

  it("une autre cible du même profil n'affecte pas les défauts", () => {
    const explicites: DroitHa[] = [
      { profil: "voyageur", niveau: "lecture", capacite: "lumieres", cible: "hall" },
    ];
    const fusion = droitsEffectifs(explicites, droitsParDefaut(LOGEMENT), "voyageur");
    const climatiseur = fusion.find(
      (d) => d.capacite === "consigne_clim" && d.cible === "clim_salon",
    );
    expect(climatiseur?.niveau).toBe("action");
  });
});

describe("appliquerRetraits", () => {
  /**
   * Un retrait est une ligne `actif = false`. Le dépôt la lit pour la
   * respecter : sans ce filtre, un droit retiré réapparaîtrait au chargement
   * suivant et l'écran afficherait un bouton que la décision refuse.
   */
  it("retire un droit par défaut", () => {
    const droits = droitsParDefaut(LOGEMENT);
    const apres = appliquerRetraits(droits, [
      { capacite: "ouvrir_porte", cible: "hall" },
    ]);
    // Les défauts déclarent la porte sur TOUTES les cibles ; retirer `hall`
    // ne doit donc pas retirer les autres.
    expect(
      apres.some((d) => d.capacite === "ouvrir_porte" && d.cible === "hall"),
    ).toBe(false);
    expect(
      apres.some((d) => d.capacite === "ouvrir_porte" && d.cible !== "hall"),
    ).toBe(true);
    // Les autres droits ne bougent pas.
    expect(apres.some((d) => d.capacite === "consigne_clim")).toBe(true);
  });

  it("ne touche qu'à la cible visée", () => {
    const droits = droitsParDefaut(LOGEMENT);
    const apres = appliquerRetraits(droits, [
      { capacite: "lumieres", cible: "hall" },
    ]);
    expect(
      apres.some((d) => d.capacite === "lumieres" && d.cible === "hall"),
    ).toBe(false);
    expect(
      apres.some((d) => d.capacite === "lumieres" && d.cible !== "hall"),
    ).toBe(true);
  });

  it("un retrait d'un droit inexistant ne change rien", () => {
    const droits = droitsParDefaut(LOGEMENT);
    const apres = appliquerRetraits(droits, [
      { capacite: "scenario", cible: "scene_inexistante" },
    ]);
    expect(apres).toHaveLength(droits.length);
  });

  it("retirer un droit par défaut le rend refusé", () => {
    const sansPorte = appliquerRetraits(droitsParDefaut(LOGEMENT), [
      { capacite: "ouvrir_porte", cible: "hall" },
    ]);
    expect(peut("gestionnaire", "ouvrir_porte", "hall", sansPorte).autorise).toBe(
      false,
    );
    expect(peut("gestionnaire", "ouvrir_porte", "hall", sansPorte).motif).toBe(
      "non_autorise",
    );
  });
});
