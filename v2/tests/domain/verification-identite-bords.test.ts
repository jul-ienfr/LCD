import { describe, expect, it } from "vitest";
import { ErreurMetier } from "@/domain/erreurs";
import {
  compterVerifications,
  ficheComplete,
  statutVerificationValide,
  validerDecisionVerification,
  verificationAttendue,
  type FicheAVerifier,
} from "@/domain/verification-identite";

const fiche: FicheAVerifier = {
  id: "fiche-1",
  tenantId: "tenant-1",
  reservationId: "resa-1",
  ref: "POL-1",
  nom: "Martin",
  prenoms: "Julie",
  nationalite: "Française",
  dateNaissance: "1988-04-12",
  lieuNaissance: "Lyon",
  domicile: "12 rue des Fleurs, 69003 Lyon",
  telephone: "0612345678",
  email: null,
  verificationStatut: "non_verifiee",
  verifieLe: null,
  verifiePar: null,
  motifRefus: null,
};

const date = new Date("2026-11-30T10:00:00Z");

describe("statutVerificationValide", () => {
  it("reconnaît les trois statuts et rejette le reste", () => {
    expect(statutVerificationValide("non_verifiee")).toBe(true);
    expect(statutVerificationValide("verifiee")).toBe(true);
    expect(statutVerificationValide("refusee")).toBe(true);
    expect(statutVerificationValide("inconnu")).toBe(false);
  });
});

describe("validerDecisionVerification — bords", () => {
  it("refuse un statut de décision inconnu", () => {
    expect(() =>
      validerDecisionVerification(fiche, {
        statut: "non_verifiee" as never,
        verifiePar: "user-1",
        verifieLe: date,
      }),
    ).toThrow(/inconnue/);
  });

  it("refuse un motif de refus trop long", () => {
    expect(() =>
      validerDecisionVerification(fiche, {
        statut: "refusee",
        motifRefus: "x".repeat(241),
        verifiePar: "user-1",
        verifieLe: date,
      }),
    ).toThrow(ErreurMetier);
  });

  it("accepte un refus avec un motif valide et un motif absent traité comme vide", () => {
    const maj = validerDecisionVerification(fiche, {
      statut: "refusee",
      motifRefus: "  pièce expirée  ",
      verifiePar: " user-1 ",
      verifieLe: date,
    });
    expect(maj).toEqual({
      statut: "refusee",
      verifieLe: date,
      verifiePar: "user-1",
      motifRefus: "pièce expirée",
    });
    expect(() =>
      validerDecisionVerification(fiche, {
        statut: "refusee",
        verifiePar: "user-1",
        verifieLe: date,
      }),
    ).toThrow(/motif/);
  });

  it("refuse un horodatage invalide", () => {
    expect(() =>
      validerDecisionVerification(fiche, {
        statut: "verifiee",
        verifiePar: "user-1",
        verifieLe: new Date("pas-une-date"),
      }),
    ).toThrow(/date/i);
  });
});

describe("autres aides", () => {
  it("ficheComplete exige un téléphone d'au moins 6 chiffres", () => {
    expect(ficheComplete({ ...fiche, telephone: "+33 6 12 34 56 78" })).toBe(
      true,
    );
    expect(ficheComplete({ ...fiche, telephone: "+33 1 2" })).toBe(false);
  });

  it("verificationAttendue est fausse pour une fiche vérifiée", () => {
    expect(verificationAttendue("verifiee")).toBe(false);
    expect(verificationAttendue("non_verifiee")).toBe(true);
    expect(verificationAttendue("refusee")).toBe(true);
  });

  it("compterVerifications ventile les statuts", () => {
    expect(
      compterVerifications([
        { verificationStatut: "verifiee" },
        { verificationStatut: "refusee" },
        { verificationStatut: "non_verifiee" },
      ]),
    ).toEqual({ total: 3, verifiees: 1, refusees: 1, enAttente: 1 });
  });
});
