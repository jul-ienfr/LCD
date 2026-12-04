import { describe, expect, it } from "vitest";
import {
  actionAutorisee,
  fenetreSejour,
} from "@/domain/ha/fenetre";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Fenêtre HA — refus de format et clôture (couverture 100 %, spec 008).
 */

const SEJOUR = { debut: "2026-12-10", fin: "2026-12-17", statut: "confirmee" };

describe("fenetreSejour — refus de format", () => {
  it("refuse un jour mal formé", () => {
    expect(() =>
      fenetreSejour({ reservation: { ...SEJOUR, debut: "10/12/2026" } }),
    ).toThrow(ErreurMetier);
  });

  it("refuse une heure de logement mal formée", () => {
    expect(() =>
      fenetreSejour({
        reservation: SEJOUR,
        logement: { checkinHeure: "25:00" },
      }),
    ).toThrow(ErreurMetier);
  });

  it("refuse un instant de clôture illisible", () => {
    expect(() =>
      fenetreSejour({ reservation: SEJOUR, cloture: { finReelle: "pas-une-date" } }),
    ).toThrow(ErreurMetier);
  });
});

describe("fenetreSejour — clôture après la fin prévue", () => {
  it("ne prolonge jamais un séjour : garde la fin prévue", () => {
    const fenetre = fenetreSejour({
      reservation: SEJOUR,
      cloture: { finReelle: "2026-12-20T10:00:00.000Z" },
    });
    expect(fenetre.valideA).toBe("2026-12-17T11:00:00.000Z");
    expect(fenetre.motif).toBe("cloturee");
  });
});

describe("actionAutorisee — séjour clôturé", () => {
  it("rend le motif cloturee après le départ réel", () => {
    const resultat = actionAutorisee({
      reservation: SEJOUR,
      cloture: { finReelle: "2026-12-12T14:00:00.000Z" },
      maintenant: "2026-12-12T15:00:00.000Z",
    });
    expect(resultat).toMatchObject({ autorisee: false, motif: "cloturee" });
  });
});