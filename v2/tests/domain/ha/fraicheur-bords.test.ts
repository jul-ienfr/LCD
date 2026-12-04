import { describe, expect, it } from "vitest";
import {
  doitRemplacer,
  etatAffichable,
} from "@/domain/ha/fraicheur";

/**
 * Fraîcheur HA — état existant illisible (couverture 100 %, spec 008).
 */

describe("doitRemplacer — état existant illisible", () => {
  it("écrase un état existant dont la date est illisible", () => {
    expect(doitRemplacer("pas-une-date", "2026-12-12T12:00:00.000Z")).toBe(true);
  });

  it("n'écrase pas quand les deux dates sont illisibles côté nouveau", () => {
    expect(doitRemplacer("2026-12-12T12:00:00.000Z", "pas-une-date")).toBe(false);
  });
});

describe("etatAffichable — bord", () => {
  it("rend un état frais à la borne des 30 secondes", () => {
    const etat = etatAffichable({
      valeur: 21,
      constateLe: "2026-12-12T11:59:30.000Z",
      maintenant: "2026-12-12T12:00:00.000Z",
    });
    expect(etat).toMatchObject({ ageS: 30, fraicheur: "frais", periem: false });
  });
});