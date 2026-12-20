import { describe, expect, it } from "vitest";
import {
  enregistrementValide,
  logementPubliable,
  motifRefusPublication,
  numeroEnregistrementValide,
  peutPublierLogement,
  validerSaisieEnregistrement,
} from "@/domain/logement";

describe("numéro d'enregistrement STR (spec 011, FR-015)", () => {
  it("accepte les formats usuels et refuse les saisies invalides", () => {
    expect(numeroEnregistrementValide("06088202600012")).toBe(true);
    expect(numeroEnregistrementValide("AB-123/45")).toBe(true);
    expect(numeroEnregistrementValide("  1234  ")).toBe(true);
    expect(numeroEnregistrementValide(null)).toBe(false);
    expect(numeroEnregistrementValide(undefined)).toBe(false);
    expect(numeroEnregistrementValide("")).toBe(false);
    expect(numeroEnregistrementValide("abc")).toBe(false);
    expect(numeroEnregistrementValide("12 34")).toBe(false);
    expect(numeroEnregistrementValide("12_34")).toBe(false);
  });

  it("exige un numéro seulement dans une commune à enregistrement obligatoire", () => {
    expect(enregistrementValide({ enregistrementObligatoire: false })).toBe(true);
    expect(
      enregistrementValide({
        enregistrementObligatoire: true,
        numeroEnregistrement: null,
      }),
    ).toBe(false);
    expect(
      enregistrementValide({
        enregistrementObligatoire: true,
        numeroEnregistrement: "06088202600012",
      }),
    ).toBe(true);
  });

  it("valide la saisie en conservant le numéro nettoyé", () => {
    expect(
      validerSaisieEnregistrement({
        numeroEnregistrement: "   ",
        enregistrementObligatoire: false,
        publie: false,
      }),
    ).toEqual({ ok: true, numeroEnregistrement: null });
    expect(
      validerSaisieEnregistrement({
        numeroEnregistrement: " 06088202600012 ",
        enregistrementObligatoire: true,
        publie: false,
      }),
    ).toEqual({ ok: true, numeroEnregistrement: "06088202600012" });
    expect(
      validerSaisieEnregistrement({
        numeroEnregistrement: "x!",
        enregistrementObligatoire: true,
        publie: false,
      }),
    ).toEqual({ ok: false, motif: "NUMERO_INVALIDE" });
    expect(
      validerSaisieEnregistrement({
        numeroEnregistrement: "",
        enregistrementObligatoire: true,
        publie: true,
      }),
    ).toEqual({ ok: false, motif: "PUBLICATION_INCOMPATIBLE" });
    expect(
      validerSaisieEnregistrement({
        numeroEnregistrement: "",
        enregistrementObligatoire: false,
        publie: true,
      }),
    ).toEqual({ ok: true, numeroEnregistrement: null });
  });

  it("donne le motif précis qui bloque la publication", () => {
    expect(
      motifRefusPublication({ statut: "inactif", coproVerifiee: true }),
    ).toBe("COPRO_NON_VERIFIEE");
    expect(
      motifRefusPublication({ statut: "actif", coproVerifiee: false }),
    ).toBe("COPRO_NON_VERIFIEE");
    expect(
      motifRefusPublication({
        statut: "actif",
        coproVerifiee: true,
        enregistrementObligatoire: false,
      }),
    ).toBeNull();
    expect(
      motifRefusPublication({
        statut: "actif",
        coproVerifiee: true,
        enregistrementObligatoire: true,
        numeroEnregistrement: "   ",
      }),
    ).toBe("ENREGISTREMENT_MANQUANT");
    expect(
      motifRefusPublication({
        statut: "actif",
        coproVerifiee: true,
        enregistrementObligatoire: true,
        numeroEnregistrement: "x!",
      }),
    ).toBe("ENREGISTREMENT_INVALIDE");
    expect(
      motifRefusPublication({
        statut: "actif",
        coproVerifiee: true,
        enregistrementObligatoire: true,
        numeroEnregistrement: "06088202600012",
      }),
    ).toBeNull();
    expect(
      motifRefusPublication({
        statut: "actif",
        coproVerifiee: true,
        enregistrementObligatoire: true,
      }),
    ).toBe("ENREGISTREMENT_MANQUANT");
  });

  it("bloque publication et visibilité publique sans numéro valide", () => {
    const base = {
      statut: "actif" as const,
      coproVerifiee: true,
      publication: "publiee" as const,
    };
    expect(
      peutPublierLogement({
        statut: "actif",
        coproVerifiee: true,
        enregistrementObligatoire: true,
        numeroEnregistrement: null,
      }),
    ).toBe(false);
    expect(
      peutPublierLogement({
        statut: "actif",
        coproVerifiee: true,
        enregistrementObligatoire: true,
        numeroEnregistrement: "06088202600012",
      }),
    ).toBe(true);
    expect(logementPubliable(base)).toBe(true);
    expect(
      logementPubliable({
        ...base,
        enregistrementObligatoire: true,
        numeroEnregistrement: "x!",
      }),
    ).toBe(false);
    expect(
      logementPubliable({
        ...base,
        enregistrementObligatoire: true,
        numeroEnregistrement: "06088202600012",
      }),
    ).toBe(true);
    expect(logementPubliable({ ...base, publication: "brouillon" })).toBe(false);
  });
});
