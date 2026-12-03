import { describe, expect, it } from "vitest";
import {
  codeLogementValide,
  logementArchive,
  nomLogementValide,
  reservationsBloquantArchivage,
  urlGuidePartenaireValide,
} from "@/domain/logement";
import type { Reservation } from "@/domain/reservation";

/**
 * Logement — archivage et codes (couverture 100 %, FR-030).
 */

function reservation(over: Partial<Reservation> = {}): Reservation {
  return {
    id: over.id ?? "r1",
    tenantId: "t1",
    logementId: over.logementId ?? "l1",
    ref: over.ref ?? "RES-1",
    clientNom: null,
    clientEmail: null,
    voyageurs: 2,
    debut: over.debut ?? "2027-01-01",
    fin: over.fin ?? "2027-01-05",
    statut: over.statut ?? "confirmee",
    montantCentimes: 0,
    source: "direct",
    fluxIcsId: null,
    departConfirmeLe: null,
    departNote: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  };
}

describe("codeLogementValide", () => {
  it("accepte un code stable en minuscules", () => {
    expect(codeLogementValide("loft-bastille")).toBe(true);
    expect(codeLogementValide("a")).toBe(true);
    expect(codeLogementValide("a".repeat(32))).toBe(true);
  });

  it("refuse les majuscules, les bords en tiret et les codes trop longs", () => {
    expect(codeLogementValide("Loft")).toBe(false);
    expect(codeLogementValide("-loft")).toBe(false);
    expect(codeLogementValide("loft-")).toBe(false);
    expect(codeLogementValide("a".repeat(33))).toBe(false);
    expect(codeLogementValide("")).toBe(false);
  });
});

describe("nomLogementValide", () => {
  it("borne le nom entre 2 et 120 caractères après nettoyage", () => {
    expect(nomLogementValide("Loft")).toBe(true);
    expect(nomLogementValide("  x  ")).toBe(false);
    expect(nomLogementValide("x".repeat(120))).toBe(true);
    expect(nomLogementValide("x".repeat(121))).toBe(false);
  });
});

describe("reservationsBloquantArchivage", () => {
  it("ne retient que les réservations du logement à venir et non terminales", () => {
    const reservations = [
      reservation({ id: "r1", ref: "RES-1", fin: "2027-01-05", statut: "confirmee" }),
      reservation({ id: "r2", ref: "RES-2", fin: "2027-01-05", statut: "annulee" }),
      reservation({ id: "r3", ref: "RES-3", fin: "2027-01-05", statut: "terminee" }),
      reservation({ id: "r4", ref: "RES-4", fin: "2026-12-31", statut: "confirmee" }),
      reservation({ id: "r5", ref: "RES-5", logementId: "l2", fin: "2027-01-05" }),
      reservation({ id: "r6", ref: "RES-6", fin: "2027-01-05", statut: "brouillon" }),
    ];
    const bloquantes = reservationsBloquantArchivage(
      reservations,
      "l1",
      "2027-01-01",
    );
    expect(bloquantes.map((item) => item.ref)).toEqual(["RES-1", "RES-6"]);
  });

  it("renvoie un tableau vide quand rien ne bloque", () => {
    expect(
      reservationsBloquantArchivage(
        [reservation({ fin: "2026-01-01" })],
        "l1",
        "2027-01-01",
      ),
    ).toEqual([]);
  });
});

describe("logementArchive", () => {
  it("n'est vrai que pour un logement archivé", () => {
    expect(logementArchive({ statut: "archive" })).toBe(true);
    expect(logementArchive({ statut: "actif" })).toBe(false);
    expect(logementArchive({ statut: "inactif" })).toBe(false);
  });
});

describe("urlGuidePartenaireValide — bornes de longueur", () => {
  it("refuse une valeur vide ou trop longue avant de tenter l'URL", () => {
    expect(urlGuidePartenaireValide("")).toBe(false);
    expect(urlGuidePartenaireValide("   ")).toBe(false);
    expect(urlGuidePartenaireValide(`https://guide.example/${"a".repeat(500)}`))
      .toBe(false);
  });

  it("accepte un guide HTTPS réel", () => {
    expect(urlGuidePartenaireValide("https://guide.touchstay.com/abc")).toBe(
      true,
    );
  });
});
