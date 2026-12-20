import { describe, expect, it } from "vitest";
import {
  COMMENTAIRE_MAX,
  LIBELLES_SOURCE_AVIS,
  SOURCES_AVIS,
  moyenneAvis,
  moyenneParSource,
  moyennesParLogementSource,
  noteAvisValide,
  sourceAvisValide,
  validerAvis,
  validerReponseAvis,
} from "@/domain/avis";
import { ErreurMetier } from "@/domain/erreurs";

describe("avis", () => {
  it("borne la note entre 1 et 5", () => {
    expect(noteAvisValide(1)).toBe(true);
    expect(noteAvisValide(5)).toBe(true);
    expect(noteAvisValide(0)).toBe(false);
    expect(noteAvisValide(6)).toBe(false);
    expect(noteAvisValide(3.5)).toBe(false);
    expect(noteAvisValide(Number.NaN)).toBe(false);
  });

  it("normalise le nom et le commentaire", () => {
    expect(
      validerAvis({ nom: "  Marie  ", note: 4, commentaire: "  Très bien  " }),
    ).toEqual({ nom: "Marie", note: 4, commentaire: "Très bien" });
    expect(validerAvis({ nom: "Marie", note: 5 }).commentaire).toBe("");
  });

  it("refuse un nom hors bornes", () => {
    expect(() => validerAvis({ nom: "A", note: 5 })).toThrow(ErreurMetier);
    expect(() => validerAvis({ nom: "a".repeat(81), note: 5 })).toThrow(
      ErreurMetier,
    );
    expect(() => validerAvis({ nom: "a".repeat(80), note: 5 })).not.toThrow();
  });

  it("refuse une note invalide", () => {
    expect(() => validerAvis({ nom: "Marie", note: 0 })).toThrow(ErreurMetier);
    expect(() => validerAvis({ nom: "Marie", note: 9 })).toThrow(ErreurMetier);
  });

  it("borne le commentaire", () => {
    const long = "a".repeat(COMMENTAIRE_MAX);
    expect(() =>
      validerAvis({ nom: "Marie", note: 5, commentaire: long }),
    ).not.toThrow();
    expect(() =>
      validerAvis({ nom: "Marie", note: 5, commentaire: `${long}a` }),
    ).toThrow(ErreurMetier);
  });

  it("calcule la moyenne arrondie au dixième", () => {
    expect(moyenneAvis([])).toBeNull();
    expect(moyenneAvis([5])).toBe(5);
    expect(moyenneAvis([5, 4])).toBe(4.5);
    expect(moyenneAvis([5, 4, 4])).toBe(4.3);
  });

  it("reconnaît les sources d'avis et leurs libellés", () => {
    for (const source of SOURCES_AVIS) {
      expect(sourceAvisValide(source), source).toBe(true);
      expect(LIBELLES_SOURCE_AVIS[source].trim(), source).not.toBe("");
    }
    expect(sourceAvisValide("tripadvisor")).toBe(false);
    expect(sourceAvisValide("")).toBe(false);
  });

  it("regroupe les moyennes par source, sans ligne vide", () => {
    const resultat = moyenneParSource([
      { note: 5, source: "airbnb" },
      { note: 4, source: "airbnb" },
      { note: 3, source: "direct" },
      { note: 5, source: undefined },
      { note: 2, source: "booking" },
    ]);
    expect(resultat).toEqual([
      { source: "direct", moyenne: 4, nombre: 2 },
      { source: "airbnb", moyenne: 4.5, nombre: 2 },
      { source: "booking", moyenne: 2, nombre: 1 },
    ]);
    expect(moyenneParSource([])).toEqual([]);
  });

  it("borne la réponse publique à un avis", () => {
    expect(validerReponseAvis("  Merci pour votre séjour.  ")).toBe(
      "Merci pour votre séjour.",
    );
    expect(() => validerReponseAvis(" ")).toThrow(ErreurMetier);
    expect(() => validerReponseAvis("a".repeat(1_001))).toThrow(ErreurMetier);
    expect(() => validerReponseAvis("a".repeat(1_000))).not.toThrow();
  });
});

describe("avis par logement et source", () => {
  it("moyenne et taux de réponse par groupe, sans ligne vide", () => {
    const resultat = moyennesParLogementSource([
      { logementId: "log-1", note: 5, source: "airbnb", reponse: "Merci" },
      { logementId: "log-1", note: 3, source: "airbnb", reponse: null },
      { logementId: "log-1", note: 4, source: "booking", reponse: null },
      { logementId: "log-2", note: 5, source: "direct", reponse: "Merci" },
    ]);

    expect(resultat).toEqual([
      {
        logementId: "log-1",
        source: "airbnb",
        nombre: 2,
        moyenne: 4,
        repondus: 1,
        tauxReponse: 0.5,
      },
      {
        logementId: "log-1",
        source: "booking",
        nombre: 1,
        moyenne: 4,
        repondus: 0,
        tauxReponse: 0,
      },
      {
        logementId: "log-2",
        source: "direct",
        nombre: 1,
        moyenne: 5,
        repondus: 1,
        tauxReponse: 1,
      },
    ]);
    expect(moyennesParLogementSource([])).toEqual([]);
  });
});

describe("moyennes par logement et source", () => {
  it("regroupe les avis sans source sous direct", () => {
    const resultat = moyennesParLogementSource([
      { logementId: "l1", note: 5 },
      { logementId: "l1", note: 4 },
      { logementId: "l1", note: 5, source: "airbnb" },
    ]);
    const direct = resultat.find((ligne) => ligne.source === "direct");
    expect(direct).toMatchObject({ nombre: 2, moyenne: 4.5 });
  });
});
