import { describe, expect, it } from "vitest";
import { CATALOGUE_CANAUX, ficheCanal } from "@/domain/canal";

describe("canal — catalogue", () => {
  it("renvoie null pour un code absent du catalogue", () => {
    expect(ficheCanal("inconnu")).toBeNull();
    expect(ficheCanal("")).toBeNull();
  });

  it("indexe chaque fiche du catalogue par son code", () => {
    for (const fiche of CATALOGUE_CANAUX) {
      expect(ficheCanal(fiche.code)).toBe(fiche);
    }
  });
});
