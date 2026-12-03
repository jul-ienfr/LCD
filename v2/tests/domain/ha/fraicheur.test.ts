/**
 * Fraîcheur d'un état HA (spec 008, T028 / FR-019).
 *
 * Ce que ces tests protègent :
 *
 * - un état vieux de 8 minutes est marqué, pas présenté comme actuel ;
 * - une horloge de box en avance ne produit pas un âge négatif ;
 * - un webhook arrivé dans le désordre ne fait pas RECULER l'affichage —
 *   l'utilisateur verrait sinon une clim à 22 °C après l'avoir mise à 24 ;
 * - un état jamais reçu n'est pas rendu comme une valeur.
 */

import { describe, expect, it } from "vitest";

import {
  ageSecondes,
  doitRemplacer,
  etatAffichable,
  FRAIS_S,
  fraicheurDe,
  PERIME_S,
} from "@/domain/ha/fraicheur";

describe("ageSecondes", () => {
  it("compte en secondes", () => {
    expect(
      ageSecondes("2026-12-03T21:00:00.000Z", "2026-12-03T21:00:42.000Z"),
    ).toBe(42);
  });

  it("ne rend jamais un âge négatif", () => {
    // Box en avance de 10 s : « -10 s » serait incompréhensible.
    expect(
      ageSecondes("2026-12-03T21:00:10.000Z", "2026-12-03T21:00:00.000Z"),
    ).toBe(0);
  });

  it("rend 0 sur une date illisible", () => {
    expect(ageSecondes("pas une date", "2026-12-03T21:00:00.000Z")).toBe(0);
  });
});

describe("fraicheurDe", () => {
  it("frais jusqu'à 30 s inclus", () => {
    expect(fraicheurDe(0)).toBe("frais");
    expect(fraicheurDe(FRAIS_S)).toBe("frais");
  });

  it("récent entre 31 s et 5 min", () => {
    expect(fraicheurDe(FRAIS_S + 1)).toBe("recent");
    expect(fraicheurDe(PERIME_S)).toBe("recent");
  });

  it("périmé au-delà de 5 min", () => {
    expect(fraicheurDe(PERIME_S + 1)).toBe("perime");
  });
});

describe("etatAffichable", () => {
  it("rend null quand aucun état n'a jamais été reçu", () => {
    // L'écran doit écrire « jamais reçu », pas « 0 » ni « null ».
    expect(
      etatAffichable({
        valeur: 21,
        constateLe: null,
        maintenant: "2026-12-03T21:00:00.000Z",
      }),
    ).toBeNull();
  });

  it("marque un état de 8 minutes comme périmé, sans le supprimer", () => {
    const affiche = etatAffichable({
      valeur: 21.5,
      constateLe: "2026-12-03T20:52:00.000Z",
      maintenant: "2026-12-03T21:00:00.000Z",
    });
    expect(affiche?.valeur).toBe(21.5);
    expect(affiche?.ageS).toBe(480);
    expect(affiche?.fraicheur).toBe("perime");
    expect(affiche?.periem).toBe(true);
  });

  it("ne marque pas un état de 10 secondes", () => {
    const affiche = etatAffichable({
      valeur: "on",
      constateLe: "2026-12-03T20:59:50.000Z",
      maintenant: "2026-12-03T21:00:00.000Z",
    });
    expect(affiche?.periem).toBe(false);
    expect(affiche?.fraicheur).toBe("frais");
  });
});

describe("doitRemplacer", () => {
  it("écrit quand rien n'existe", () => {
    expect(doitRemplacer(null, "2026-12-03T21:00:00.000Z")).toBe(true);
  });

  it("écrit quand la nouvelle constatation est plus récente", () => {
    expect(
      doitRemplacer("2026-12-03T21:00:00.000Z", "2026-12-03T21:00:05.000Z"),
    ).toBe(true);
  });

  it("ignore un webhook plus ancien arrivé en retard", () => {
    expect(
      doitRemplacer("2026-12-03T21:00:05.000Z", "2026-12-03T21:00:00.000Z"),
    ).toBe(false);
  });

  it("accepte un état de même instant (rejeu idempotent)", () => {
    expect(
      doitRemplacer("2026-12-03T21:00:00.000Z", "2026-12-03T21:00:00.000Z"),
    ).toBe(true);
  });

  it("refuse une date illisible côté nouveau", () => {
    expect(doitRemplacer("2026-12-03T21:00:00.000Z", "pas une date")).toBe(false);
  });
});
