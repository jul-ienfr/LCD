import { describe, expect, it } from "vitest";
import {
  normaliserSpecialites,
  normaliserTelephone,
  profilCorrespondAuFiltre,
  specialitePrestataireValide,
  trierPrestataires,
  validerProfilPrestataire,
  type ProfilPrestataire,
} from "@/domain/prestataire";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Prestataire — branches de bord (couverture 100 %).
 */
function profil(partiel: Partial<ProfilPrestataire> = {}): ProfilPrestataire {
  return {
    userId: "u1",
    tenantId: "t1",
    nom: "Alice",
    email: "alice@example.test",
    telephone: null,
    specialites: [],
    tarifHoraireCentimes: null,
    zones: [],
    rcExpireLe: null,
    actif: true,
    ...partiel,
  };
}

describe("prestataire : bords", () => {
  it("ignore les spécialités vides ou seulement composées d'espaces", () => {
    const retenues = normaliserSpecialites(["  ", "menage"]);
    expect(retenues).toEqual(["menage"]);
    expect(specialitePrestataireValide("menage")).toBe(true);
    expect(specialitePrestataireValide("plomberie")).toBe(false);
    expect(() => normaliserSpecialites(["plomberie"])).toThrow(ErreurMetier);
  });

  it("accepte un téléphone absent", () => {
    expect(normaliserTelephone(null)).toBeNull();
    expect(normaliserTelephone(undefined)).toBeNull();
    expect(normaliserTelephone("   ")).toBeNull();
  });

  it("applique les listes par défaut quand le profil est vide", () => {
    expect(validerProfilPrestataire({})).toEqual({
      telephone: null,
      specialites: [],
      tarifHoraireCentimes: null,
      zoneIds: [],
    });
  });

  it("trie un tarif nul comme non renseigné, puis par nom", () => {
    const sansTarifA = profil({ userId: "a", nom: "Zoe", tarifHoraireCentimes: null });
    const sansTarifB = profil({ userId: "b", nom: "Anna", tarifHoraireCentimes: null });
    const avecTarif = profil({ userId: "c", nom: "Bea", tarifHoraireCentimes: 1_000 });

    const tri = trierPrestataires([sansTarifA, avecTarif, sansTarifB]);
    // Le tarif connu d'abord, puis les nuls par nom.
    expect(tri.map((p) => p.userId)).toEqual(["c", "b", "a"]);
  });

  it("filtre sans spécialité ni zone demandées", () => {
    expect(profilCorrespondAuFiltre(profil(), {})).toBe(true);
  });
});
