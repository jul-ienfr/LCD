import { describe, expect, it } from "vitest";
import {
  normaliserSpecialites,
  normaliserTelephone,
  prestataireCompatible,
  profilCorrespondAuFiltre,
  trierPrestataires,
  validerProfilPrestataire,
  validerTarifHoraire,
  type ProfilPrestataire,
} from "@/domain/prestataire";

function profil(
  surcharge: Partial<ProfilPrestataire> = {},
): ProfilPrestataire {
  return {
    userId: "u1",
    tenantId: "t1",
    nom: "Ada",
    email: "ada@example.test",
    telephone: null,
    specialites: [],
    tarifHoraireCentimes: null,
    zones: [],
    rcExpireLe: "2027-01-01",
    actif: true,
    ...surcharge,
  };
}

const AUJOURDHUI = "2026-11-30";

describe("profil prestataire (FR-049)", () => {
  it("normalise les spécialités dans l’ordre canonique et déduplique", () => {
    expect(
      normaliserSpecialites(["Autre", "menage", " MENAGE ", "accueil"]),
    ).toEqual(["menage", "accueil", "autre"]);
    expect(normaliserSpecialites([])).toEqual([]);
    expect(() => normaliserSpecialites(["plomberie"])).toThrowError(
      /Spécialité inconnue/,
    );
  });

  it("accepte un téléphone usuel et rejette les caractères exotiques", () => {
    expect(normaliserTelephone(" +33 (0)6 12 34 56 78 ")).toBe(
      "+33 (0)6 12 34 56 78",
    );
    expect(normaliserTelephone("   ")).toBeNull();
    expect(() => normaliserTelephone("06<script>")).toThrowError(
      /Téléphone invalide/,
    );
  });

  it("borne le tarif horaire à un entier positif raisonnable", () => {
    expect(validerTarifHoraire(null)).toBeNull();
    expect(validerTarifHoraire(2_500)).toBe(2_500);
    expect(() => validerTarifHoraire(-1)).toThrowError(/tarif horaire/);
    expect(() => validerTarifHoraire(1.5)).toThrowError(/tarif horaire/);
    expect(() => validerTarifHoraire(10_000_001)).toThrowError(/tarif horaire/);
  });

  it("nettoie et trie les zones du profil", () => {
    const valide = validerProfilPrestataire({
      specialites: ["menage"],
      zoneIds: [" zone-b ", "zone-a", "zone-b", " "],
    });
    expect(valide.zoneIds).toEqual(["zone-a", "zone-b"]);
  });

  it("refuse un prestataire inactif, sans RC ou hors spécialité/zone", () => {
    const mission = { type: "menage", zoneId: "zone-a", aujourdHui: AUJOURDHUI };
    expect(prestataireCompatible(profil(), mission)).toBe(true);
    expect(prestataireCompatible(profil({ actif: false }), mission)).toBe(false);
    expect(
      prestataireCompatible(profil({ rcExpireLe: "2026-11-29" }), mission),
    ).toBe(false);
    expect(
      prestataireCompatible(profil({ specialites: ["maintenance"] }), mission),
    ).toBe(false);
    expect(
      prestataireCompatible(
        profil({ zones: [{ id: "zone-b", nom: "Nord" }] }),
        mission,
      ),
    ).toBe(false);
    expect(
      prestataireCompatible(
        profil({
          specialites: ["menage"],
          zones: [{ id: "zone-a", nom: "Centre" }],
        }),
        mission,
      ),
    ).toBe(true);
  });

  it("laisse passer une mission sans zone même si le prestataire est zoné", () => {
    expect(
      prestataireCompatible(
        profil({ zones: [{ id: "zone-b", nom: "Nord" }] }),
        { type: "autre", aujourdHui: AUJOURDHUI },
      ),
    ).toBe(true);
  });

  it("filtre l’annuaire par spécialité et zone explicites", () => {
    const fiche = profil({
      specialites: ["menage"],
      zones: [{ id: "zone-a", nom: "Centre" }],
    });
    expect(profilCorrespondAuFiltre(fiche, {})).toBe(true);
    expect(profilCorrespondAuFiltre(fiche, { specialite: "menage" })).toBe(true);
    expect(
      profilCorrespondAuFiltre(fiche, { specialite: "maintenance" }),
    ).toBe(false);
    expect(profilCorrespondAuFiltre(fiche, { zoneId: "zone-a" })).toBe(true);
    expect(profilCorrespondAuFiltre(fiche, { zoneId: "zone-b" })).toBe(false);
  });

  it("trie par tarif croissant puis par nom, tarifs nuls en dernier", () => {
    const ordre = trierPrestataires([
      profil({ userId: "a", nom: "Zoé", tarifHoraireCentimes: null }),
      profil({ userId: "b", nom: "Bea", tarifHoraireCentimes: 3_000 }),
      profil({ userId: "c", nom: "Ana", tarifHoraireCentimes: 2_000 }),
      profil({ userId: "d", nom: "Yan", tarifHoraireCentimes: 3_000 }),
    ]);
    expect(ordre.map((entree) => entree.userId)).toEqual(["c", "b", "d", "a"]);
  });
});
