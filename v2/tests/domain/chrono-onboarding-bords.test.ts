import { describe, expect, it } from "vitest";
import {
  construireChrono,
  formaterDureeChrono,
} from "@/domain/chrono-onboarding";

const debut = new Date("2026-11-10T08:00:00.000Z");

describe("chrono d'onboarding — bords", () => {
  it("utilise maintenant quand aucune étape n'est franchie", () => {
    const maintenant = new Date(debut.getTime() + 10 * 60_000);
    const chrono = construireChrono(debut, [], maintenant);
    expect(chrono.termine).toBe(false);
    // L'étape « debut » est toujours présente : le total part d'elle.
    expect(chrono.totalMs).toBe(0);
    expect(chrono.etapes.every((etape) => etape.dureeMs === null)).toBe(true);
  });

  it("ne recule jamais dans le temps pour un événement antérieur", () => {
    const chrono = construireChrono(debut, [
      { action: "logement.creer", createdAt: new Date(debut.getTime() - 1) },
    ]);
    expect(chrono.totalMs).toBe(0);
    expect(chrono.etapes.find((e) => e.code === "logement")?.depuisDebutMs).toBe(
      0,
    );
  });

  it("formate les heures rondes et les jours ronds", () => {
    expect(formaterDureeChrono(5 * 60_000)).toBe("5 min");
    expect(formaterDureeChrono(60 * 60_000)).toBe("1 h");
    expect(formaterDureeChrono(48 * 60 * 60_000)).toBe("2 j");
  });
});
