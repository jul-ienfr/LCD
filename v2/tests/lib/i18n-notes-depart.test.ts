import { describe, expect, it } from "vitest";
import { LOCALES } from "@/domain/langue";
import { dictionnaire } from "@/lib/i18n";
import { catalogueInvite } from "@/lib/i18n/catalogues/invite";

const CLES = ["noteMenageDepart", "noteEtatDesLieuxDepart"] as const;

describe("notes de départ voyageur : localisées dans la langue de l'action", () => {
  it("porte les deux notes dans les 18 langues", () => {
    for (const locale of LOCALES) {
      const voyageur = catalogueInvite(locale.code).voyageur;
      for (const cle of CLES) {
        expect(voyageur[cle].trim().length, `${locale.code}.${cle}`).toBeGreaterThan(10);
      }
    }
  });

  it("garde le texte français historique", () => {
    const voyageur = catalogueInvite("fr").voyageur;
    expect(voyageur.noteMenageDepart).toBe(
      "Créé automatiquement à la confirmation du départ voyageur.",
    );
    expect(voyageur.noteEtatDesLieuxDepart).toBe(
      "Brouillon créé automatiquement au départ voyageur.",
    );
  });

  it("ne laisse pas de texte français en repli dans les autres langues", () => {
    const source = catalogueInvite("fr").voyageur;
    for (const locale of LOCALES) {
      if (locale.code === "fr") continue;
      const voyageur = catalogueInvite(locale.code).voyageur;
      for (const cle of CLES) {
        expect(voyageur[cle], `${locale.code}.${cle}`).not.toBe(source[cle]);
      }
    }
  });

  it("sert la langue demandée et se replie sur le français", () => {
    expect(dictionnaire("en").noteMenageDepart).toBe(
      "Created automatically when the guest confirms departure.",
    );
    expect(dictionnaire("en").noteEtatDesLieuxDepart).toBe(
      "Draft created automatically when the guest departs.",
    );
    expect(dictionnaire("inconnue").noteMenageDepart).toBe(
      "Créé automatiquement à la confirmation du départ voyageur.",
    );
  });
});
