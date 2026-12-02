import { describe, expect, it } from "vitest";
import {
  analyserLogementsCsv,
  analyserReservationsCsv,
  parserCsv,
  progressionOnboarding,
  resumeImport,
} from "@/domain/import-csv";

/**
 * Import CSV et onboarding (US8) — cas de bord, pour la couverture 100 %
 * (FR-030) : en-têtes défectueux, colonnes manquantes, valeurs invalides et
 * guillemets non fermés. Complète `tests/import.test.ts`.
 */

describe("parseur CSV — en-têtes", () => {
  it("signale un en-tête contenant une colonne vide", () => {
    const resultat = parserCsv("code,,nom\nappart-1,x,Studio");
    expect(resultat.erreurs.some((e) => e.message === "En-tête vide.")).toBe(true);
  });

  it("signale les colonnes en double", () => {
    const resultat = parserCsv("code,code,nom\nappart-1,appart-1,Studio");
    expect(resultat.erreurs[0]?.message).toContain("Colonne(s) en double");
    expect(resultat.erreurs[0]?.message).toContain("code");
  });

  it("ignore les lignes entièrement vides", () => {
    const resultat = parserCsv("code,nom\n,,\nappart-1,Studio");
    expect(resultat.lignes).toHaveLength(1);
  });

  it("signale un guillemet non fermé en fin de fichier", () => {
    const resultat = parserCsv('code,nom\nappart-1,"Studio');
    expect(resultat.erreurs.some((e) => e.message.includes("Guillemet non fermé"))).toBe(
      true,
    );
  });

  it("accepte un saut de ligne à l'intérieur d'un champ entre guillemets", () => {
    const resultat = parserCsv('code,nom\nappart-1,"Studio\nrue A"');
    expect(resultat.lignes[0]?.valeurs.nom).toBe("Studio\nrue A");
  });

  it("rend une liste d'en-têtes vide quand le fichier n'a aucune ligne", () => {
    const resultat = parserCsv("");
    expect(resultat.entetes).toEqual([]);
    expect(resultat.lignes).toEqual([]);
  });

  it("ne garde aucune donnée quand une ligne vide précède l'en-tête", () => {
    // La ligne vide consomme l'enregistrement 1 : la vraie ligne d'en-tête
    // devient une donnée sans en-tête, donc rien n'est retenu.
    const resultat = parserCsv("\ncode,nom\nappart-1,Studio");
    expect(resultat.entetes).toEqual([]);
    expect(resultat.lignes).toEqual([]);
  });

  it("détecte le séparateur même avec un en-tête entre guillemets", () => {
    const resultat = parserCsv('"code";"nom"\nappart-1;Studio');
    expect(resultat.entetes).toEqual(["code", "nom"]);
    expect(resultat.lignes[0]?.valeurs.nom).toBe("Studio");
  });
});

describe("analyse logements — colonnes et valeurs", () => {
  it("refuse un fichier sans les colonnes code et nom", () => {
    const resultat = analyserLogementsCsv("adresse\n12 rue A");
    expect(resultat.erreurs[0]?.message).toContain("code, nom");
    expect(resultat.lignes).toEqual([]);
  });

  it("signale un nom de logement trop court", () => {
    const resultat = analyserLogementsCsv("code,nom\nappart-1,A");
    expect(resultat.erreurs[0]?.message).toContain("2 à 120 caractères");
  });

  it("accepte un code et un nom valides, adresse vide en null", () => {
    const resultat = analyserLogementsCsv("code,nom,adresse\nappart-1,Studio,");
    expect(resultat.lignes).toEqual([
      { numero: 2, code: "appart-1", nom: "Studio", adresse: null },
    ]);
  });
});

describe("analyse réservations — colonnes et valeurs", () => {
  const codes = ["appart-1"];

  it("refuse un fichier sans colonne obligatoire", () => {
    const resultat = analyserReservationsCsv("ref,logement\nR1,appart-1", codes);
    expect(resultat.erreurs[0]?.message).toContain("debut");
    expect(resultat.erreurs[0]?.message).toContain("fin");
  });

  it("signale une référence vide", () => {
    const resultat = analyserReservationsCsv(
      "ref,logement,debut,fin\n,appart-1,2027-01-01,2027-01-03",
      codes,
    );
    expect(resultat.erreurs[0]?.message).toContain("Référence vide");
  });

  it("signale un logement inconnu", () => {
    const resultat = analyserReservationsCsv(
      "ref,logement,debut,fin\nR1,inconnu,2027-01-01,2027-01-03",
      codes,
    );
    expect(resultat.erreurs[0]?.message).toContain("Logement inconnu");
  });

  it("signale des dates au mauvais format", () => {
    const resultat = analyserReservationsCsv(
      "ref,logement,debut,fin\nR1,appart-1,01/01/2027,2027-01-03",
      codes,
    );
    expect(resultat.erreurs[0]?.message).toContain("AAAA-MM-JJ");
  });

  it("signale une fin antérieure ou égale au début", () => {
    const resultat = analyserReservationsCsv(
      "ref,logement,debut,fin\nR1,appart-1,2027-01-03,2027-01-03",
      codes,
    );
    expect(resultat.erreurs[0]?.message).toContain("postérieure au début");
  });

  it("signale un montant négatif et un nombre de voyageurs nul", () => {
    const negatif = analyserReservationsCsv(
      "ref,logement,debut,fin,montant_centimes\nR1,appart-1,2027-01-01,2027-01-03,-5",
      codes,
    );
    expect(negatif.erreurs[0]?.message).toContain("Montant");
    const zero = analyserReservationsCsv(
      "ref,logement,debut,fin,voyageurs\nR1,appart-1,2027-01-01,2027-01-03,0",
      codes,
    );
    expect(zero.erreurs[0]?.message).toContain("voyageurs");
  });

  it("applique les valeurs par défaut (0 centime, 1 voyageur, client null)", () => {
    const resultat = analyserReservationsCsv(
      "ref,logement,debut,fin\nR1,appart-1,2027-01-01,2027-01-03",
      codes,
    );
    expect(resultat.lignes[0]).toMatchObject({
      ref: "R1",
      montantCentimes: 0,
      voyageurs: 1,
      clientNom: null,
    });
  });

  it("signale une référence en double dans le fichier", () => {
    const resultat = analyserReservationsCsv(
      [
        "ref,logement,debut,fin",
        "R1,appart-1,2027-01-01,2027-01-03",
        "R1,appart-1,2027-02-01,2027-02-03",
      ].join("\n"),
      codes,
    );
    expect(resultat.lignes).toHaveLength(1);
    expect(resultat.erreurs[0]?.message).toContain("en double");
  });
});

describe("résumé et onboarding", () => {
  it("résume un import sans erreur et avec erreurs", () => {
    expect(resumeImport(3, [])).toBe("3 ligne(s) importée(s).");
    expect(resumeImport(2, [{ ligne: 2, message: "x" }])).toBe(
      "2 ligne(s) importée(s), 1 erreur(s).",
    );
  });

  it("progresse jusqu'au terme du parcours d'onboarding", () => {
    expect(progressionOnboarding({})).toMatchObject({
      faites: 0,
      termine: false,
      prochaine: "logement",
    });
    const tout = Object.fromEntries(
      [
        "logement",
        "guide",
        "prix",
        "planning",
        "equipe",
        "messages",
        "reservation",
      ].map((code) => [code, true]),
    );
    expect(progressionOnboarding(tout)).toMatchObject({
      pourcentage: 100,
      termine: true,
      prochaine: null,
    });
  });
});