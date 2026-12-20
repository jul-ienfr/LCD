import { describe, expect, it } from "vitest";
import {
  resumerLitiges,
  validerLitige,
  validerResolution,
} from "@/domain/litige-releve";

describe("litige de relevé", () => {
  it("accepte un motif connu et une description utile", () => {
    expect(
      validerLitige({
        motif: "commission",
        description: "  Le taux appliqué ne correspond pas au mandat.  ",
      }),
    ).toEqual({
      motif: "commission",
      description: "Le taux appliqué ne correspond pas au mandat.",
    });
  });

  it("refuse un motif inconnu ou une description vide", () => {
    expect(() =>
      validerLitige({ motif: "inconnu", description: "Assez long" }),
    ).toThrow(/motif/i);
    expect(() =>
      validerLitige({ motif: "autre", description: "   " }),
    ).toThrow(/Décrivez/i);
  });

  it("n’accepte que les décisions accepté ou refusé, avec un texte", () => {
    expect(
      validerResolution({ statut: "accepte", resolution: "Geste commercial" }),
    ).toEqual({ statut: "accepte", resolution: "Geste commercial" });
    expect(() =>
      validerResolution({ statut: "ouvert", resolution: "En cours" }),
    ).toThrow(/décision/i);
    expect(() =>
      validerResolution({ statut: "refuse", resolution: " " }),
    ).toThrow(/décision prise/i);
  });

  it("résume les statuts, le taux et le délai moyen", () => {
    const resume = resumerLitiges(
      [
        {
          statut: "accepte",
          createdAt: new Date("2026-11-01T00:00:00Z"),
          resoluLe: new Date("2026-11-03T00:00:00Z"),
        },
        {
          statut: "refuse",
          createdAt: new Date("2026-11-05T00:00:00Z"),
          resoluLe: new Date("2026-11-08T00:00:00Z"),
        },
        {
          statut: "ouvert",
          createdAt: new Date("2026-11-10T00:00:00Z"),
          resoluLe: null,
        },
      ],
      12,
    );
    expect(resume).toEqual({
      total: 3,
      ouverts: 1,
      acceptes: 1,
      refuses: 1,
      tauxLitige: 0.25,
      delaiMoyenJours: 2.5,
    });
  });

  it("renvoie des taux nuls sans relevé ou sans résolution", () => {
    expect(
      resumerLitiges(
        [
          {
            statut: "ouvert",
            createdAt: new Date("2026-11-10T00:00:00Z"),
            resoluLe: null,
          },
        ],
        0,
      ),
    ).toMatchObject({ tauxLitige: null, delaiMoyenJours: null });
  });
});
describe("bornes des textes de litige", () => {
  it("refuse une description et une résolution trop longues", () => {
    expect(() =>
      validerLitige({ motif: "commission", description: "a".repeat(1_001) }),
    ).toThrow();
    expect(() =>
      validerResolution({ statut: "accepte", resolution: "a".repeat(1_001) }),
    ).toThrow();
  });
});
