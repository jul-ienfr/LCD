import { describe, expect, it } from "vitest";
import {
  avancerStatut,
  refSinistreValide,
  statutSinistreValide,
  typeSinistreValide,
  validerDeclaration,
} from "@/domain/sinistre";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Sinistres — refus (couverture 100 %, FR-030).
 */

const base = {
  type: "degat_eaux",
  date: "2026-11-01",
  description: "Fuite sous l'évier de la cuisine",
  montantEstimeCentimes: 50_000,
};

describe("prédicats", () => {
  it("valide les références, types et statuts", () => {
    expect(refSinistreValide("SIN-2026-01")).toBe(true);
    expect(refSinistreValide("ab")).toBe(false);
    expect(typeSinistreValide("vol")).toBe(true);
    expect(typeSinistreValide("tempete")).toBe(false);
    expect(statutSinistreValide("clos")).toBe(true);
    expect(statutSinistreValide("ouvert")).toBe(false);
  });
});

describe("validerDeclaration — refus", () => {
  it("refuse un type inconnu", () => {
    expect(() => validerDeclaration({ ...base, type: "tempete" })).toThrow(
      ErreurMetier,
    );
  });

  it("refuse une date illisible ou future", () => {
    expect(() => validerDeclaration({ ...base, date: "2026-13-01" })).toThrow(
      ErreurMetier,
    );
    expect(() => validerDeclaration({ ...base, date: "2999-01-01" })).toThrow(
      ErreurMetier,
    );
  });

  it("refuse une description trop courte ou trop longue", () => {
    expect(() => validerDeclaration({ ...base, description: "court" })).toThrow(
      ErreurMetier,
    );
    expect(() =>
      validerDeclaration({ ...base, description: "x".repeat(2001) }),
    ).toThrow(ErreurMetier);
  });

  it("refuse un montant estimé négatif ou non entier", () => {
    expect(() =>
      validerDeclaration({ ...base, montantEstimeCentimes: -1 }),
    ).toThrow(ErreurMetier);
    expect(() =>
      validerDeclaration({ ...base, montantEstimeCentimes: 1.5 }),
    ).toThrow(ErreurMetier);
  });

  it("refuse une franchise supérieure au montant estimé", () => {
    expect(() =>
      validerDeclaration({ ...base, franchiseCentimes: 60_000 }),
    ).toThrow(ErreurMetier);
  });

  it("refuse un numéro de déclaration trop long", () => {
    expect(() =>
      validerDeclaration({ ...base, numeroDeclaration: "x".repeat(65) }),
    ).toThrow(ErreurMetier);
  });

  it("accepte une déclaration sans franchise ni numéro", () => {
    expect(validerDeclaration(base)).toMatchObject({
      franchiseCentimes: 0,
      numeroDeclaration: null,
      montantIndemniseCentimes: null,
    });
  });
});

describe("avancerStatut — refus", () => {
  it("refuse d'avancer un dossier clos", () => {
    expect(() => avancerStatut({ statut: "clos" })).toThrow(ErreurMetier);
  });

  it("exige le montant indemnisé à l'étape indemnisation", () => {
    expect(() => avancerStatut({ statut: "expertise" })).toThrow(ErreurMetier);
    expect(() =>
      avancerStatut({ statut: "expertise", montantIndemniseCentimes: -1 }),
    ).toThrow(ErreurMetier);
  });
});
