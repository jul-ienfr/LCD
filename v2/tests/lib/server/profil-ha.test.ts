/**
 * Résolution du profil HA depuis un rôle (spec 008, T012).
 *
 * Une seule table pour l'API et les écrans. `gestionnaire` est un alias
 * d'`operateur` (D0) ; un rôle inconnu ne devient jamais un profil.
 */

import { describe, expect, it } from "vitest";

import { profilHaDepuisRole } from "@/lib/server/profil-ha";

describe("profilHaDepuisRole", () => {
  it("reconnaît les quatre populations", () => {
    expect(profilHaDepuisRole("admin")).toBe("admin");
    expect(profilHaDepuisRole("super_admin")).toBe("admin");
    expect(profilHaDepuisRole("hote")).toBe("gestionnaire");
    expect(profilHaDepuisRole("operateur")).toBe("gestionnaire");
    expect(profilHaDepuisRole("proprietaire")).toBe("proprietaire");
  });

  it("refuse tout rôle hors des quatre populations", () => {
    expect(profilHaDepuisRole("comptable")).toBeNull();
    expect(profilHaDepuisRole("prestataire")).toBeNull();
    expect(profilHaDepuisRole("voyageur")).toBeNull();
    expect(profilHaDepuisRole(null)).toBeNull();
    expect(profilHaDepuisRole(undefined)).toBeNull();
    expect(profilHaDepuisRole("")).toBeNull();
  });
});
