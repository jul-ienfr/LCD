import { describe, expect, it } from "vitest";
import { optimiserTournee, type VisiteTournee } from "@/domain/tournee";

function visite(
  id: string,
  options: Partial<VisiteTournee> = {},
): VisiteTournee {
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

describe("optimiserTournee", () => {
  it("enchaîne deux visites à la même adresse sans trajet", () => {
    const tournee = optimiserTournee([
      visite("a", { adresse: "1 rue des Lilas" }),
      visite("b", { adresse: "1 rue des Lilas" }),
    ]);
    expect(tournee.etapes.map((etape) => etape.id)).toEqual(["a", "b"]);
    expect(tournee.etapes[1]?.trajetMinutes).toBe(0);
    expect(tournee.etapes[1]?.arrivee).toBe("09:00");
    expect(tournee.trajetTotalMinutes).toBe(0);
    expect(tournee.fin).toBe("10:00");
  });

  it("regroupe par zone avant de changer de zone", () => {
    const tournee = optimiserTournee([
      visite("a", { zoneId: "zone-1" }),
      visite("b", { zoneId: "zone-2", adresse: "9 rue Haute" }),
    ]);
    expect(tournee.etapes[0]?.id).toBe("a");
    expect(tournee.etapes[1]?.trajetMinutes).toBe(30);
    expect(tournee.fin).toBe("10:30");
  });

  it("respecte un rendez-vous fixe et reporte une visite trop longue", () => {
    const tournee = optimiserTournee([
      visite("fixe", { heure: "10:00", dureeMinutes: 60 }),
      visite("longue", { dureeMinutes: 120 }),
    ]);
    expect(tournee.etapes.map((etape) => etape.id)).toEqual([
      "fixe",
      "longue",
    ]);
    expect(tournee.etapes[0]?.arrivee).toBe("08:00");
    expect(tournee.etapes[0]?.depart).toBe("11:00");
    expect(tournee.etapes[0]?.enRetard).toBe(false);
    expect(tournee.etapes[1]?.arrivee).toBe("11:10");
    expect(tournee.etapes[1]?.depart).toBe("13:10");
  });

  it("insère une visite souple qui tient avant le rendez-vous", () => {
    const tournee = optimiserTournee([
      visite("fixe", { heure: "12:00" }),
      visite("courte", { dureeMinutes: 60 }),
    ]);
    expect(tournee.etapes.map((etape) => etape.id)).toEqual([
      "courte",
      "fixe",
    ]);
    expect(tournee.etapes[0]?.depart).toBe("09:00");
    expect(tournee.etapes[1]?.arrivee).toBe("09:10");
    expect(tournee.etapes[1]?.depart).toBe("13:00");
  });

  it("signale un rendez-vous déjà dépassé", () => {
    const tournee = optimiserTournee([visite("fixe", { heure: "07:30" })]);
    expect(tournee.etapes[0]?.arrivee).toBe("08:00");
    expect(tournee.etapes[0]?.enRetard).toBe(true);
    expect(tournee.enRetard).toBe(1);
    expect(tournee.etapes[0]?.depart).toBe("09:00");
  });

  it("applique la durée par défaut et l'heure de début demandée", () => {
    const tournee = optimiserTournee([visite("a", { dureeMinutes: null })], {
      heureDebut: "14:00",
      dureeDefautMinutes: 45,
    });
    expect(tournee.etapes[0]?.arrivee).toBe("14:00");
    expect(tournee.etapes[0]?.depart).toBe("14:45");
  });

  it("traite une heure invalide comme une visite souple", () => {
    const tournee = optimiserTournee([visite("a", { heure: "9:00" })]);
    expect(tournee.etapes[0]?.enRetard).toBe(false);
    expect(tournee.etapes).toHaveLength(1);
  });

  it("reste déterministe à coût égal", () => {
    const tournee = optimiserTournee([
      visite("b", { zoneId: "zone-1" }),
      visite("a", { zoneId: "zone-1" }),
    ]);
    expect(tournee.etapes.map((etape) => etape.id)).toEqual(["a", "b"]);
  });

  it("retourne une tournée vide sans erreur", () => {
    const tournee = optimiserTournee([]);
    expect(tournee.etapes).toEqual([]);
    expect(tournee.fin).toBe("08:00");
    expect(tournee.trajetTotalMinutes).toBe(0);
    expect(tournee.enRetard).toBe(0);
  });
});
