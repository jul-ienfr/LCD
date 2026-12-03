import { describe, expect, it } from "vitest";
import { optimiserTournee, type VisiteTournee } from "@/domain/tournee";

/**
 * Tournée staff — cas limites (couverture 100 %, FR-030).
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

describe("optimiserTournee — cas limites", () => {
  it("traite une tournée vide", () => {
    const tournee = optimiserTournee([]);
    expect(tournee.etapes).toEqual([]);
    expect(tournee.fin).toBe("08:00");
  });

  it("ignore une heure fixe invalide et la traite comme souple", () => {
    const tournee = optimiserTournee([visite("a", { heure: "25:99" })]);
    expect(tournee.etapes[0]?.id).toBe("a");
    expect(tournee.etapes[0]?.enRetard).toBe(false);
  });

  it("utilise la durée par défaut quand la durée est nulle", () => {
    const tournee = optimiserTournee([visite("a", { dureeMinutes: 0 })]);
    expect(tournee.etapes[0]?.depart).toBe("09:00");
  });

  it("ne compte aucun trajet quand il n'y a pas de point de départ", () => {
    const tournee = optimiserTournee([visite("a")]);
    expect(tournee.etapes[0]?.trajetMinutes).toBe(0);
  });

  it("compte un trajet inconnu entre deux zones sans adresse", () => {
    const tournee = optimiserTournee([
      visite("a", { zoneId: null }),
      visite("b", { zoneId: null }),
    ]);
    expect(tournee.etapes).toHaveLength(2);
  });

  it("marque en retard une visite fixe atteinte après l'heure", () => {
    // Deux rendez-vous fixes dans l'ordre : le second est atteint en retard.
    const tournee = optimiserTournee([
      visite("un", { heure: "08:00", dureeMinutes: 120 }),
      visite("deux", { heure: "08:30" }),
    ]);
    const deux = tournee.etapes.find((etape) => etape.id === "deux");
    expect(deux?.enRetard).toBe(true);
  });

  it("respecte une heure de départ personnalisée", () => {
    const tournee = optimiserTournee([visite("a")], { heureDebut: "10:00" });
    expect(tournee.etapes[0]?.arrivee).toBe("10:00");
  });
});