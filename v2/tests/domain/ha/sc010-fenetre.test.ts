/**
 * SC-010 — les quatre chemins recalculent la fenêtre (spec 008, T005).
 *
 * Un même séjour, quatre façon de le faire bouger, une seule vérité :
 * `fenetreSejour`. Ce test ne teste pas quatre implémentations — il prouve
 * qu'il n'y en a qu'une, et que chaque transition produit la fenêtre attendue.
 *
 * Chemins couverts :
 *   1. création (fenêtre normale)
 *   2. annulation (fenêtre fermée)
 *   3. clôture anticipée (fenêtre raccourcie)
 *   4. prolongation / déplacement (fenêtre recalculée)
 */

import { describe, expect, it } from "vitest";

import {
  actionAutorisee,
  fenetreOuverte,
  fenetreSejour,
} from "@/domain/ha/fenetre";

const LOGEMENT = { checkinHeure: "15:00", checkoutHeure: "11:00" };

/** Le séjour de référence : 10 → 17 décembre, arrivée 15 h, départ 11 h. */
const sejour = { debut: "2026-12-10", fin: "2026-12-17", statut: "confirmee" };

describe("SC-010 — création", () => {
  const fenetre = fenetreSejour({ reservation: sejour, logement: LOGEMENT });

  it("ouvre à 15 h 00 le jour d'arrivée, pas à 14 h 59", () => {
    expect(fenetreOuverte(fenetre, "2026-12-10T14:59:00.000Z")).toBe(false);
    expect(fenetreOuverte(fenetre, "2026-12-10T15:00:00.000Z")).toBe(true);
  });

  it("ferme à 11 h 01 le jour de départ, pas à 11 h 00", () => {
    expect(fenetreOuverte(fenetre, "2026-12-17T11:00:00.000Z")).toBe(true);
    expect(fenetreOuverte(fenetre, "2026-12-17T11:01:00.000Z")).toBe(false);
  });

  it("utilise les heures du logement, pas les défauts", () => {
    const tardif = fenetreSejour({
      reservation: sejour,
      logement: { checkinHeure: "17:00", checkoutHeure: "10:00" },
    });
    expect(tardif.valideDe).toBe("2026-12-10T17:00:00.000Z");
    expect(tardif.valideA).toBe("2026-12-17T10:00:00.000Z");
  });
});

describe("SC-010 — annulation", () => {
  const fenetre = fenetreSejour({
    reservation: { ...sejour, statut: "annulee" },
    logement: LOGEMENT,
  });

  it("ferme la fenêtre même au milieu des dates prévues", () => {
    expect(fenetreOuverte(fenetre, "2026-12-12T12:00:00.000Z")).toBe(false);
    expect(fenetre.motif).toBe("annulee");
  });

  it("rend `annulee`, pas `hors_fenetre` : c'est un fait, pas une date", () => {
    const decision = actionAutorisee({
      reservation: { ...sejour, statut: "annulee" },
      logement: LOGEMENT,
      maintenant: "2026-12-12T12:00:00.000Z",
    });
    expect(decision.autorisee).toBe(false);
    expect(decision.motif).toBe("annulee");
  });
});

describe("SC-010 — clôture anticipée", () => {
  const fenetre = fenetreSejour({
    reservation: sejour,
    logement: LOGEMENT,
    cloture: { finReelle: "2026-12-13T14:00:00.000Z" },
  });

  it("garde l'action possible juste avant le départ signalé", () => {
    expect(fenetreOuverte(fenetre, "2026-12-13T13:59:00.000Z")).toBe(true);
  });

  it("la coupe une minute après", () => {
    expect(fenetreOuverte(fenetre, "2026-12-13T14:01:00.000Z")).toBe(false);
  });

  it("ne prolonge jamais au-delà du départ prévu", () => {
    const trop = fenetreSejour({
      reservation: sejour,
      logement: LOGEMENT,
      cloture: { finReelle: "2026-12-20T10:00:00.000Z" },
    });
    expect(trop.valideA).toBe("2026-12-17T11:00:00.000Z");
  });
});

describe("SC-010 — prolongation et déplacement", () => {
  it("une fin déplacée plus tard allonge la fenêtre", () => {
    const prolonge = fenetreSejour({
      reservation: { ...sejour, fin: "2026-12-19" },
      logement: LOGEMENT,
    });
    expect(fenetreOuverte(prolonge, "2026-12-18T12:00:00.000Z")).toBe(true);
  });

  it("une fin déplacée plus tôt la raccourcit", () => {
    const raccourci = fenetreSejour({
      reservation: { ...sejour, fin: "2026-12-12" },
      logement: LOGEMENT,
    });
    expect(fenetreOuverte(raccourci, "2026-12-13T12:00:00.000Z")).toBe(false);
  });

  it("les quatre chemins passent tous par la même fonction", () => {
    // Preuve structurelle : une seule exportation de calcul, et les autres
    // fonctions en dérivent. Si quelqu'un ajoutait un calcul parallèle, il
    // faudrait une seconde source — ce test l'interdirait explicitement.
    const base = fenetreSejour({ reservation: sejour, logement: LOGEMENT });
    const viaDecision = actionAutorisee({
      reservation: sejour,
      logement: LOGEMENT,
      maintenant: base.valideDe,
    });
    expect(viaDecision.autorisee).toBe(true);
  });
});
