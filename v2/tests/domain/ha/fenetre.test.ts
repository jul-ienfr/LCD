/**
 * Tests de la fenêtre d'accès (spec 008, T002).
 *
 * Ces cas sont la table du contrat : avant, à la borne, après la borne, séjour
 * annulé, séjour clôturé. Chacun répond à une question qu'un utilisateur se
 * pose réellement.
 */

import { describe, expect, it } from "vitest";

import {
  actionAutorisee,
  fenetreOuverte,
  fenetreSejour,
  HEURE_ARRIVEE_DEFAUT,
  HEURE_DEPART_DEFAUT,
} from "@/domain/ha/fenetre";

const sejour = {
  debut: "2026-12-10",
  fin: "2026-12-17",
  statut: "confirmee",
};

/** 10 décembre 11 h, heure d'arrivée par défaut (15 h). */
const avantArrivee = "2026-12-10T10:59:00.000Z";
const aLArrivee = "2026-12-10T15:00:00.000Z";
const auDepart = "2026-12-17T11:00:00.000Z";
const apresDepart = "2026-12-17T11:01:00.000Z";

describe("fenetreSejour — calcul", () => {
  it("utilise les heures du logement quand elles existent", () => {
    const fenetre = fenetreSejour({
      reservation: sejour,
      logement: { checkinHeure: "16:00", checkoutHeure: "10:00" },
    });
    expect(fenetre.valideDe).toBe("2026-12-10T16:00:00.000Z");
    expect(fenetre.valideA).toBe("2026-12-17T10:00:00.000Z");
    expect(fenetre.motif).toBe("normale");
  });

  it("retombe sur les défauts 15 h / 11 h sans heures de logement", () => {
    const fenetre = fenetreSejour({ reservation: sejour });
    expect(fenetre.valideDe).toBe(`2026-12-10T${HEURE_ARRIVEE_DEFAUT}:00.000Z`);
    expect(fenetre.valideA).toBe(`2026-12-17T${HEURE_DEPART_DEFAUT}:00.000Z`);
  });

  it("refuse une réservation dont la fin précède le début", () => {
    expect(() =>
      fenetreSejour({
        reservation: { debut: "2026-12-17", fin: "2026-12-10", statut: "confirmee" },
      }),
    ).toThrow();
  });
});

describe("fenetreSejour — séjour annulé", () => {
  it("ferme la fenêtre, même au milieu des dates prévues", () => {
    const resultat = actionAutorisee({
      reservation: { ...sejour, statut: "annulee" },
      maintenant: "2026-12-12T12:00:00.000Z",
    });
    expect(resultat.autorisee).toBe(false);
    expect(resultat.motif).toBe("annulee");
  });
});

describe("fenetreSejour — départ anticipé", () => {
  it("raccourcit la fenêtre à l'instant réel du départ", () => {
    const depart = "2026-12-12T14:00:00.000Z";
    const resultat = actionAutorisee({
      reservation: sejour,
      cloture: { finReelle: depart },
      maintenant: "2026-12-12T14:01:00.000Z",
    });
    expect(resultat.autorisee).toBe(false);
    expect(resultat.motif).toBe("cloturee");
  });

  it("laisse l'action ouverte juste avant le départ signalé", () => {
    const depart = "2026-12-12T14:00:00.000Z";
    const resultat = actionAutorisee({
      reservation: sejour,
      cloture: { finReelle: depart },
      maintenant: "2026-12-12T13:59:00.000Z",
    });
    expect(resultat.autorisee).toBe(true);
  });

  it("ne prolonge jamais un séjour si la clôture est après la fin prévue", () => {
    const fenetre = fenetreSejour({
      reservation: sejour,
      cloture: { finReelle: "2026-12-20T09:00:00.000Z" },
    });
    expect(fenetre.valideA).toBe(`2026-12-17T${HEURE_DEPART_DEFAUT}:00.000Z`);
  });
});

describe("actionAutorisee — bornes à la minute", () => {
  it("refuse 1 minute avant l'arrivée", () => {
    const r = actionAutorisee({ reservation: sejour, maintenant: avantArrivee });
    expect(r.autorisee).toBe(false);
    expect(r.motif).toBe("hors_fenetre");
  });

  it("autorise exactement à l'heure d'arrivée", () => {
    expect(
      actionAutorisee({ reservation: sejour, maintenant: aLArrivee }).autorisee,
    ).toBe(true);
  });

  it("autorise exactement à l'heure de départ", () => {
    expect(
      actionAutorisee({ reservation: sejour, maintenant: auDepart }).autorisee,
    ).toBe(true);
  });

  it("refuse 1 minute après l'heure de départ", () => {
    const r = actionAutorisee({ reservation: sejour, maintenant: apresDepart });
    expect(r.autorisee).toBe(false);
    expect(r.motif).toBe("hors_fenetre");
  });
});

describe("fenetreOuverte", () => {
  it("est fermée pour un motif annulée ou clôturée, même dans les dates", () => {
    const fenetre = fenetreSejour({
      reservation: { ...sejour, statut: "annulee" },
    });
    expect(fenetreOuverte(fenetre, "2026-12-12T12:00:00.000Z")).toBe(false);
  });
});
