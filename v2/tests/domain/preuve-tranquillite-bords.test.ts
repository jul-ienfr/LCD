import { describe, expect, it } from "vitest";
import {
  depassement,
  lettreTranquillite,
  refPreuveValide,
  resumeCarnet,
  validerPreuve,
  type PreuveTranquillite,
} from "@/domain/preuve-tranquillite";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Carnet de tranquillité — bords de validation et de lettre (100 %, FR-030).
 */

const MAINTENANT = new Date("2026-10-25T12:00:00Z");

function preuve(over: Partial<PreuveTranquillite>): PreuveTranquillite {
  return {
    id: over.id ?? crypto.randomUUID(),
    tenantId: "t1",
    logementId: "l1",
    ref: over.ref ?? "preuve-1000",
    type: over.type ?? "db",
    date: over.date ?? "2026-10-20",
    moment: "moment" in over ? (over.moment ?? null) : "nuit",
    valeurDb: "valeurDb" in over ? (over.valeurDb ?? null) : 62,
    note: over.note ?? "",
    createdAt: new Date(),
  };
}

describe("refPreuveValide", () => {
  it("accepte une référence alphanumérique et refuse les autres", () => {
    expect(refPreuveValide("preuve-1000")).toBe(true);
    expect(refPreuveValide("ab")).toBe(false);
    expect(refPreuveValide("preuve 1000")).toBe(false);
    expect(refPreuveValide("x".repeat(65))).toBe(false);
  });
});

describe("validerPreuve — bords", () => {
  it("refuse une date invalide avant la borne future", () => {
    expect(() =>
      validerPreuve({ type: "attestation", date: "2026-13-01", note: "Test" }),
    ).toThrow(ErreurMetier);
  });

  it("refuse une mesure non entière, nulle ou trop forte", () => {
    for (const valeurDb of [0, 1.5, 121, "62"]) {
      expect(() =>
        validerPreuve({
          type: "db",
          date: "2026-10-20",
          moment: "jour",
          valeurDb: valeurDb as number,
        }),
      ).toThrow(ErreurMetier);
    }
  });

  it("refuse une note trop longue sur une mesure", () => {
    expect(() =>
      validerPreuve({
        type: "db",
        date: "2026-10-20",
        moment: "jour",
        valeurDb: 50,
        note: "x".repeat(1001),
      }),
    ).toThrow(ErreurMetier);
  });

  it("refuse une note trop longue sur une attestation", () => {
    expect(() =>
      validerPreuve({
        type: "attestation",
        date: "2026-10-20",
        note: "x".repeat(1001),
      }),
    ).toThrow(ErreurMetier);
  });

  it("accepte une mesure avec une note vide", () => {
    expect(
      validerPreuve({
        type: "db",
        date: "2026-10-20",
        moment: "jour",
        valeurDb: 50,
        note: null,
      }),
    ).toMatchObject({ note: "", moment: "jour" });
  });
});

describe("depassement", () => {
  it("applique le seuil de jour quand le moment est absent", () => {
    expect(
      depassement({ type: "db", moment: null, valeurDb: 56 }),
    ).toBe(true);
    expect(
      depassement({ type: "db", moment: null, valeurDb: 55 }),
    ).toBe(false);
  });
});

describe("resumeCarnet", () => {
  it("prend 0 comme valeur par défaut quand une mesure n'a pas de dB", () => {
    const resume = resumeCarnet([
      preuve({ date: "2026-10-20", valeurDb: 62 }),
      preuve({ id: "x", date: "2026-10-21", valeurDb: null }),
    ], MAINTENANT);
    expect(resume.maxDb).toBe(62);
  });
});

describe("lettreTranquillite — bords", () => {
  it("produit une lettre sans adresse, sans preuve et sans dépassement", () => {
    const lettre = lettreTranquillite({
      logement: "Villa",
      preuves: [],
      maintenant: MAINTENANT,
    });
    expect(lettre).toContain(
      "mon logement « Villa », tenu sur les douze derniers mois.",
    );
    expect(lettre).toContain("Aucun événement sur la période.");
    expect(lettre).toContain("Aucune mesure ne dépasse");
    expect(lettre).toContain("Fait le 25/10/2026");
  });

  it("nomme le maximum relevé quand un dépassement existe", () => {    const lettre = lettreTranquillite({
      logement: "Villa",
      adresse: "1 rue A",
      preuves: [
        preuve({ date: "2026-10-20", valeurDb: 80, note: "" }),
        preuve({
          id: "i",
          type: "intervention",
          date: "2026-10-21",
          moment: null,
          valeurDb: null,
          note: "Passage gardien",
        }),
      ],
      maintenant: MAINTENANT,
    });
    expect(lettre).toContain("maximum relevé de 80 dB");
    expect(lettre).toContain("dépassement du seuil");
    expect(lettre).toContain("(intervention)");
  });

  it("accepte une date par défaut et une mesure sans dépassement", () => {
    const lettre = lettreTranquillite({
      logement: "Villa",
      preuves: [
        preuve({ date: "2026-10-20", valeurDb: 30, moment: "nuit" }),
      ],
    });
    expect(lettre).not.toContain("dépassement du seuil");
    expect(lettre).toContain("Aucune mesure ne dépasse");
  });
});
