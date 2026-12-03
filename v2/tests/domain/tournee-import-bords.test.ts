import { describe, expect, it } from "vitest";
import { optimiserTournee, type VisiteTournee } from "@/domain/tournee";

/**
 * Tournée — départage et cas limites (couverture 100 %, FR-030).
 */

function visite(id: string, options: Partial<VisiteTournee> = {}): VisiteTournee {
  return {
    id,
    logementId: `log-${id}`,
    adresse: null,
    zoneId: "zone-1",
    heure: null,
    dureeMinutes: 60,
    ...options,
  };
}

describe("optimiserTournee — départage des fixes", () => {
  it("départage deux fixes à la même heure par zone puis par identifiant", () => {
    const tournee = optimiserTournee([
      visite("b", { heure: "09:00", zoneId: "zone-2" }),
      visite("a", { heure: "09:00", zoneId: "zone-1" }),
      visite("c", { heure: "09:00", zoneId: null }),
    ]);
    expect(tournee.etapes.map((e) => e.id)).toEqual(["c", "a", "b"]);
  });

  it("départage deux fixes même heure et même zone par identifiant", () => {
    const tournee = optimiserTournee([
      visite("z", { heure: "09:00" }),
      visite("a", { heure: "09:00" }),
    ]);
    expect(tournee.etapes.map((e) => e.id)).toEqual(["a", "z"]);
  });

  it("place deux fixes même heure mêlant zone connue et inconnue", () => {
    const tournee = optimiserTournee([
      visite("x", { heure: "10:00", zoneId: "zone-b" }),
      visite("y", { heure: "10:00", zoneId: null }),
    ]);
    expect(tournee.etapes.map((e) => e.id)).toEqual(["y", "x"]);
  });

  it("trie deux fixes de zones connues différentes dans les deux sens", () => {
    const tournee = optimiserTournee([
      visite("m", { heure: "11:00", zoneId: "zone-z" }),
      visite("n", { heure: "11:00", zoneId: "zone-a" }),
    ]);
    expect(tournee.etapes.map((e) => e.id)).toEqual(["n", "m"]);
  });

  it("mélange plusieurs zones et une zone absente à la même heure", () => {
    const tournee = optimiserTournee([
      visite("sans-zone", { heure: "12:00", zoneId: null }),
      visite("zone-b", { heure: "12:00", zoneId: "zone-b" }),
      visite("zone-a", { heure: "12:00", zoneId: "zone-a" }),
      visite("zone-c", { heure: "12:00", zoneId: "zone-c" }),
    ]);
    expect(tournee.etapes.map((e) => e.id)).toEqual([
      "sans-zone",
      "zone-a",
      "zone-b",
      "zone-c",
    ]);
  });
});

describe("optimiserTournee — heures de départ", () => {
  it("retombe sur 08:00 quand l'heure de départ est invalide", () => {
    const tournee = optimiserTournee([visite("a")], { heureDebut: "99:99" });
    expect(tournee.etapes[0]?.arrivee).toBe("08:00");
  });
});

describe("optimiserTournee — adresses", () => {
  it("normalise les accents et la casse pour comparer les adresses", () => {
    const tournee = optimiserTournee([
      visite("a", { adresse: "1 Rue des Lilas" }),
      visite("b", { adresse: "1 rue des lilas" }),
    ]);
    expect(tournee.etapes[1]?.trajetMinutes).toBe(0);
  });

  it("traite une adresse vide comme inconnue", () => {
    const tournee = optimiserTournee([
      visite("a", { adresse: "   " }),
      visite("b", { adresse: "   " }),
    ]);
    // Adresses vides : zone identique → trajet même zone.
    expect(tournee.etapes[1]?.trajetMinutes).toBe(10);
  });
});
