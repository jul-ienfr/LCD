import { describe, expect, it } from "vitest";
import { motifsRefusFrequents, validerDemandeSejour } from "@/domain/demande-sejour";

/**
 * Demande de séjour — validation (couverture 100 %, FR-030).
 */

const base = { nom: "Camille Test", email: "camille@exemple.fr" };

describe("validerDemandeSejour — refus", () => {
  it("refuse un nom trop court ou trop long", () => {
    expect(() => validerDemandeSejour({ ...base, nom: "A" })).toThrow(
      "2 et 120 caractères",
    );
    expect(() => validerDemandeSejour({ ...base, nom: "x".repeat(121) })).toThrow(
      "2 et 120 caractères",
    );
  });

  it("refuse un e-mail invalide", () => {
    expect(() => validerDemandeSejour({ ...base, email: "pas-un-email" })).toThrow(
      "Adresse email invalide",
    );
  });

  it("refuse un numéro de téléphone trop long", () => {
    expect(() =>
      validerDemandeSejour({ ...base, telephone: "0".repeat(41) }),
    ).toThrow("téléphone trop long");
  });

  it("refuse un nombre de voyageurs hors bornes", () => {
    expect(() => validerDemandeSejour({ ...base, voyageurs: 0 })).toThrow(
      "1 et 20",
    );
    expect(() => validerDemandeSejour({ ...base, voyageurs: 21 })).toThrow(
      "1 et 20",
    );
    expect(() => validerDemandeSejour({ ...base, voyageurs: 1.5 })).toThrow(
      "1 et 20",
    );
  });

  it("refuse un message trop long", () => {
    expect(() =>
      validerDemandeSejour({ ...base, message: "x".repeat(4001) }),
    ).toThrow("Message trop long");
  });

  it("refuse des dates incomplètes ou invalides", () => {
    expect(() =>
      validerDemandeSejour({ ...base, arrivee: "2027-06-01" }),
    ).toThrow("les deux dates, ou aucune");
    expect(() =>
      validerDemandeSejour({
        ...base,
        arrivee: "2027-06-01",
        depart: "pas-une-date",
      }),
    ).toThrow("Dates invalides");
  });

  it("refuse un départ avant l'arrivée", () => {
    expect(() =>
      validerDemandeSejour({
        ...base,
        arrivee: "2027-06-10",
        depart: "2027-06-01",
      }),
    ).toThrow("départ doit suivre l'arrivée");
  });

  it("accepte une demande valide avec et sans dates", () => {
    expect(() => validerDemandeSejour(base)).not.toThrow();
    expect(() =>
      validerDemandeSejour({
        ...base,
        arrivee: "2027-06-01",
        depart: "2027-06-05",
        voyageurs: 4,
        telephone: "0612345678",
        message: "Bonjour",
      }),
    ).not.toThrow();
  });
});

describe("motifsRefusFrequents", () => {
  it("regroupe les refus par motif, casse et espaces ignorés", () => {
    expect(
      motifsRefusFrequents([
        { statut: "refusee", motifRefus: "Dates déjà prises" },
        { statut: "refusee", motifRefus: "  dates  déjà   prises " },
        { statut: "refusee", motifRefus: "Budget trop serré" },
        { statut: "refusee", motifRefus: null },
        { statut: "refusee", motifRefus: "   " },
        { statut: "convertie", motifRefus: "Dates déjà prises" },
        { statut: "qualifiee", motifRefus: null },
      ]),
    ).toEqual([
      { motif: "", nombre: 2 },
      { motif: "Dates déjà prises", nombre: 2 },
      { motif: "Budget trop serré", nombre: 1 },
    ]);
  });

  it("trie par nombre décroissant puis par motif et tolère le vide", () => {
    expect(motifsRefusFrequents([])).toEqual([]);
    expect(
      motifsRefusFrequents([
        { statut: "refusee", motifRefus: "Zebre" },
        { statut: "refusee", motifRefus: "Alpha" },
      ]),
    ).toEqual([
      { motif: "Alpha", nombre: 1 },
      { motif: "Zebre", nombre: 1 },
    ]);
  });
});