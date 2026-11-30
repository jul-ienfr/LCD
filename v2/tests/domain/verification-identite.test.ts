import { describe, expect, it } from "vitest";
import { ErreurMetier } from "@/domain/erreurs";
import {
  compterVerifications,
  ficheComplete,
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
  telephone: "+33 6 12 34 56 78",
  email: null,
  verificationStatut: "non_verifiee",
  verifieLe: null,
  verifiePar: null,
  motifRefus: null,
};

const date = new Date("2026-11-30T10:00:00Z");

describe("ficheComplete", () => {
  it("accepte une fiche renseignée", () => {
    expect(ficheComplete(fiche)).toBe(true);
  });

  it("refuse une fiche sans domicile ni téléphone exploitable", () => {
    expect(ficheComplete({ ...fiche, domicile: "" })).toBe(false);
    expect(ficheComplete({ ...fiche, telephone: "12" })).toBe(false);
  });
});

describe("validerDecisionVerification", () => {
  it("valide une identité vérifiée et efface tout motif", () => {
    const maj = validerDecisionVerification(fiche, {
      statut: "verifiee",
      motifRefus: "ancien motif",
      verifiePar: " user-1 ",
      verifieLe: date,
    });
    expect(maj).toEqual({
      statut: "verifiee",
      verifieLe: date,
      verifiePar: "user-1",
      motifRefus: null,
    });
  });

  it("refuse une validation si la fiche est incomplète", () => {
    expect(() =>
      validerDecisionVerification(
        { ...fiche, nationalite: "" },
        { statut: "verifiee", verifiePar: "user-1", verifieLe: date },
      ),
    ).toThrow(ErreurMetier);
  });

  it("exige un motif pour un refus", () => {
    expect(() =>
      validerDecisionVerification(fiche, {
        statut: "refusee",
        motifRefus: "  ",
        verifiePar: "user-1",
        verifieLe: date,
      }),
    ).toThrow(/motif/);
    expect(() =>
      validerDecisionVerification(fiche, {
        statut: "refusee",
        motifRefus: "pièce expirée",
        verifiePar: "user-1",
        verifieLe: date,
      }),
    ).not.toThrow();
  });

  it("borne le motif entre 3 et 240 caractères", () => {
    expect(() =>
      validerDecisionVerification(fiche, {
        statut: "refusee",
        motifRefus: "ab",
        verifiePar: "user-1",
        verifieLe: date,
      }),
    ).toThrow(/3 à 240/);
    expect(() =>
      validerDecisionVerification(fiche, {
        statut: "refusee",
        motifRefus: "x".repeat(241),
        verifiePar: "user-1",
        verifieLe: date,
      }),
    ).toThrow(/3 à 240/);
  });

  it("exige un auteur et une date valide", () => {
    expect(() =>
      validerDecisionVerification(fiche, {
        statut: "verifiee",
        verifiePar: "",
        verifieLe: date,
      }),
    ).toThrow(/auteur/);
    expect(() =>
      validerDecisionVerification(fiche, {
        statut: "verifiee",
        verifiePar: "user-1",
        verifieLe: new Date("invalide"),
      }),
    ).toThrow(/date/);
  });
});

describe("suivi des vérifications", () => {
  it("considère une fiche vérifiée comme déjà traitée", () => {
    expect(verificationAttendue("non_verifiee")).toBe(true);
    expect(verificationAttendue("refusee")).toBe(true);
    expect(verificationAttendue("verifiee")).toBe(false);
  });

  it("compte les statuts", () => {
    expect(
      compterVerifications([
        { verificationStatut: "verifiee" },
        { verificationStatut: "verifiee" },
        { verificationStatut: "refusee" },
        { verificationStatut: "non_verifiee" },
      ]),
    ).toEqual({ total: 4, verifiees: 2, refusees: 1, enAttente: 1 });
  });
});
