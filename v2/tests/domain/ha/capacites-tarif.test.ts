/**
 * Tests des capacités et de la politique tarifaire (spec 008, T008/T009).
 */

import { describe, expect, it } from "vitest";

import {
  CAPACITES_PAR_DEFAUT,
  chargerCapacites,
  motifValeurInvalide,
  validerCapacite,
} from "@/domain/ha/capacites";
import {
  calculerProlongation,
  nuitsEntre,
  politiqueDe,
  remiseBpDe,
} from "@/domain/ha/politique-tarifaire";

describe("capacités — validation", () => {
  it("charge le jeu par défaut sans erreur", () => {
    const capacites = chargerCapacites(CAPACITES_PAR_DEFAUT);
    expect(capacites.has("consigne_clim")).toBe(true);
    expect(capacites.get("lire_etat")?.niveau).toBe("lecture");
  });

  it("refuse un domaine qui ressemble à un entity_id", () => {
    expect(() =>
      validerCapacite("pirate", {
        domaine: "light.salon",
        service: "turn_on",
        type: "booleen",
      }),
    ).toThrow();
  });

  it("refuse un service avec un point", () => {
    expect(() =>
      validerCapacite("pirate", {
        domaine: "light",
        service: "salon.turn_on",
        type: "booleen",
      }),
    ).toThrow();
  });

  it("refuse des bornes incohérentes", () => {
    expect(() =>
      validerCapacite("clim", {
        domaine: "climate",
        service: "set_temperature",
        type: "nombre",
        bornes: { min: 30, max: 16 },
      }),
    ).toThrow();
  });
});

describe("capacités — validation de valeur", () => {
  const clim = CAPACITES_PAR_DEFAUT.consigne_clim!;

  it("accepte une valeur dans les bornes", () => {
    expect(motifValeurInvalide(clim, 22)).toBeNull();
  });

  it("refuse une valeur sous la borne basse", () => {
    expect(motifValeurInvalide(clim, 12)).toBe("hors_bornes");
  });

  it("refuse une valeur au-dessus de la borne haute", () => {
    expect(motifValeurInvalide(clim, 32)).toBe("hors_bornes");
  });

  it("refuse une valeur non numérique", () => {
    expect(motifValeurInvalide(clim, "22")).toBe("valeur_non_numerique");
  });
});

describe("politique de prolongation — calcul", () => {
  const reservation = {
    debut: "2026-12-10",
    fin: "2026-12-13",
    montantCentimes: 90000, // 3 nuits à 300 €
  };

  const grille = new Map<string, number>([
    ["2026-12-13", 12000],
    ["2026-12-14", 12000],
  ]);

  it("compte les nuits entre deux dates", () => {
    expect(nuitsEntre("2026-12-10", "2026-12-13")).toBe(3);
  });

  it("grille_courante : somme des prix des dates ajoutées", () => {
    const p = calculerProlongation({
      reservation,
      logement: { prolongationPolitique: "grille_courante" },
      nuitsSupplementaires: 2,
      prixGrille: grille,
    });
    expect(p.montantAjouteCentimes).toBe(24000);
    expect(p.detail).toHaveLength(2);
  });

  it("pleine_nuit : prix MOYEN de la réservation", () => {
    const p = calculerProlongation({
      reservation,
      logement: { prolongationPolitique: "pleine_nuit" },
      nuitsSupplementaires: 2,
      prixGrille: grille,
    });
    // 90 000 / 3 nuits = 30 000 par nuit × 2
    expect(p.montantAjouteCentimes).toBe(60000);
  });

  it("degressif : applique la remise sur le prix de la grille", () => {
    const p = calculerProlongation({
      reservation,
      logement: { prolongationPolitique: "degressif", prolongationRemiseBp: 2000 },
      nuitsSupplementaires: 2,
      prixGrille: grille,
    });
    // 12 000 × 0,8 = 9 600 par nuit × 2
    expect(p.montantAjouteCentimes).toBe(19200);
  });

  it("refuse une date sans prix, plutôt que de deviner", () => {
    expect(() =>
      calculerProlongation({
        reservation,
        logement: { prolongationPolitique: "grille_courante" },
        nuitsSupplementaires: 3, // la 3ᵉ date manque
        prixGrille: grille,
      }),
    ).toThrow();
  });

  it("défaut sur grille_courante quand le logement ne dit rien", () => {
    expect(politiqueDe(undefined)).toBe("grille_courante");
    expect(politiqueDe({})).toBe("grille_courante");
  });

  it("borne la remise à 50 %", () => {
    expect(remiseBpDe({})).toBe(1000);
    expect(() => remiseBpDe({ prolongationRemiseBp: 6000 })).toThrow();
  });

  it("refuse un nombre de nuits nul ou négatif", () => {
    expect(() =>
      calculerProlongation({
        reservation,
        nuitsSupplementaires: 0,
        prixGrille: grille,
      }),
    ).toThrow();
  });
});

describe("politique pleine_nuit — indépendante de la grille", () => {
  /**
   * Défaut corrigé : `calculerProlongation` exigeait une grille AVANT de
   * regarder la politique. Un logement en `pleine_nuit` dont les tarifs ne
   * sont pas saisis ne pouvait donc pas prolonger, alors que son prix vient du
   * montant de la réservation et de la grille.
   */
  const reservation = {
    debut: "2026-12-10",
    fin: "2026-12-12",
    montantCentimes: 20_000, // 10 000 la nuit sur deux nuits
  };

  it("calcule sans aucune date dans la grille", () => {
    const calcul = calculerProlongation({
      reservation,
      logement: { prolongationPolitique: "pleine_nuit" },
      nuitsSupplementaires: 2,
      prixGrille: new Map(),
    });
    expect(calcul.montantAjouteCentimes).toBe(20_000);
    expect(calcul.detail).toHaveLength(2);
    expect(calcul.detail.every((d) => d.prixCentimes === 10_000)).toBe(true);
  });

  it("grille_courante exige toujours une date, elle", () => {
    expect(() =>
      calculerProlongation({
        reservation,
        logement: { prolongationPolitique: "grille_courante" },
        nuitsSupplementaires: 1,
        prixGrille: new Map(),
      }),
    ).toThrow(/Aucun prix/);
  });

  it("degressif exige toujours une date, elle", () => {
    expect(() =>
      calculerProlongation({
        reservation,
        logement: {
          prolongationPolitique: "degressif",
          prolongationRemiseBp: 1000,
        },
        nuitsSupplementaires: 1,
        prixGrille: new Map(),
      }),
    ).toThrow(/Aucun prix/);
  });
});
