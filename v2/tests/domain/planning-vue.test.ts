import { describe, expect, it } from "vitest";
import {
  construireVueMultiBiens,
  validerDeplacement,
  type ReservationPlanning,
} from "@/domain/planning-vue";

const logements = [
  { id: "log-1", nom: "Villa A", code: "A" },
  { id: "log-2", nom: "Studio B", code: "B" },
];

function sejour(
  id: string,
  logementId: string,
  debut: string,
  fin: string,
  statut = "confirmee",
): ReservationPlanning {
  return { id, logementId, ref: id, debut, fin, statut };
}

describe("construireVueMultiBiens", () => {
  it("crée une ligne par logement et une cellule par jour", () => {
    const vue = construireVueMultiBiens("2026-11", logements, [], []);
    expect(vue).toHaveLength(2);
    expect(vue[0]?.cellules).toHaveLength(30);
    expect(vue[0]?.cellules[0]?.date).toBe("2026-11-01");
    expect(vue[1]?.cellules[29]?.date).toBe("2026-11-30");
  });

  it("place un séjour sur les nuits, pas sur le jour de départ", () => {
    const vue = construireVueMultiBiens(
      "2026-11",
      logements,
      [sejour("A1", "log-1", "2026-11-10", "2026-11-13")],
      [],
    );
    const cellules = vue[0]?.cellules ?? [];
    const jours = cellules
      .filter((cellule) => cellule.reservations.length > 0)
      .map((cellule) => cellule.date);
    expect(jours).toEqual(["2026-11-10", "2026-11-11", "2026-11-12"]);
  });

  it("ne mélange pas les logements", () => {
    const vue = construireVueMultiBiens(
      "2026-11",
      logements,
      [
        sejour("A1", "log-1", "2026-11-10", "2026-11-12"),
        sejour("B1", "log-2", "2026-11-10", "2026-11-12"),
      ],
      [],
    );
    expect(vue[0]?.cellules[9]?.reservations.map((r) => r.id)).toEqual(["A1"]);
    expect(vue[1]?.cellules[9]?.reservations.map((r) => r.id)).toEqual(["B1"]);
  });

  it("marque les jours bloqués sans masquer un séjour", () => {
    const vue = construireVueMultiBiens(
      "2026-11",
      logements,
      [sejour("A1", "log-1", "2026-11-10", "2026-11-12")],
      [{ id: "b1", logementId: "log-1", debut: "2026-11-11", fin: "2026-11-13" }],
    );
    expect(vue[0]?.cellules[9]?.bloquee).toBe(false);
    expect(vue[0]?.cellules[10]?.bloquee).toBe(true);
    expect(vue[0]?.cellules[10]?.reservations).toHaveLength(1);
  });

  it("trie les séjours d'une même journée par début puis référence", () => {
    const vue = construireVueMultiBiens(
      "2026-11",
      [logements[0]!],
      [
        sejour("B", "log-1", "2026-11-02", "2026-11-05"),
        sejour("A", "log-1", "2026-11-01", "2026-11-04"),
      ],
      [],
    );
    expect(vue[0]?.cellules[2]?.reservations.map((r) => r.id)).toEqual([
      "A",
      "B",
    ]);
  });
});

describe("validerDeplacement", () => {
  const existant = sejour("A1", "log-1", "2026-11-10", "2026-11-13");
  const autre = sejour("A2", "log-1", "2026-11-20", "2026-11-22");

  it("conserve la durée du séjour", () => {
    const resultat = validerDeplacement({
      reservation: existant,
      nouveauDebut: "2026-11-15",
      reservations: [existant, autre],
      blocages: [],
    });
    expect(resultat).toMatchObject({
      ok: true,
      debut: "2026-11-15",
      fin: "2026-11-18",
    });
  });

  it("ignore le séjour déplacé dans la détection de chevauchement", () => {
    const resultat = validerDeplacement({
      reservation: existant,
      nouveauDebut: "2026-11-11",
      reservations: [existant],
      blocages: [],
    });
    expect(resultat.ok).toBe(true);
  });

  it("refuse un chevauchement avec un autre séjour", () => {
    const resultat = validerDeplacement({
      reservation: existant,
      nouveauDebut: "2026-11-19",
      reservations: [existant, autre],
      blocages: [],
    });
    expect(resultat).toMatchObject({ ok: false, motif: "chevauchement" });
  });

  it("accepte un séjour adjacent sans chevauchement", () => {
    const resultat = validerDeplacement({
      reservation: existant,
      nouveauDebut: "2026-11-17",
      reservations: [existant, autre],
      blocages: [],
    });
    expect(resultat.ok).toBe(true);
  });

  it("refuse un chevauchement avec un blocage OTA", () => {
    const resultat = validerDeplacement({
      reservation: existant,
      nouveauDebut: "2026-11-15",
      reservations: [existant],
      blocages: [
        { id: "b1", logementId: "log-1", debut: "2026-11-16", fin: "2026-11-18" },
      ],
    });
    expect(resultat).toMatchObject({ ok: false, motif: "blocage" });
  });

  it("ignore les blocages d'un autre logement", () => {
    const resultat = validerDeplacement({
      reservation: existant,
      nouveauDebut: "2026-11-15",
      reservations: [existant],
      blocages: [
        { id: "b1", logementId: "log-2", debut: "2026-11-15", fin: "2026-11-18" },
      ],
    });
    expect(resultat.ok).toBe(true);
  });

  it("refuse une date invalide", () => {
    const resultat = validerDeplacement({
      reservation: existant,
      nouveauDebut: "2026-02-31",
      reservations: [existant],
      blocages: [],
    });
    expect(resultat).toMatchObject({ ok: false, motif: "dates_invalides" });
  });

  it("ignore une réservation annulée", () => {
    const annulee = sejour("A3", "log-1", "2026-11-15", "2026-11-18", "annulee");
    const resultat = validerDeplacement({
      reservation: existant,
      nouveauDebut: "2026-11-15",
      reservations: [existant, annulee],
      blocages: [],
    });
    expect(resultat.ok).toBe(true);
  });
});
