import { describe, expect, it } from "vitest";
import { OBLIGATIONS_CONFORMITE } from "@/domain/conformite-publique";
import { LOCALES } from "@/domain/langue";
import { catalogueInvite } from "@/lib/i18n/catalogues/invite";
import { traductionsConformitePublique } from "@/lib/i18n/public/conformite-publique";

const CODES = ["enregistrement", "dpe-ges", "copro", "taxe", "police"] as const;
const CHAMPS = ["titre", "resume", "portee"] as const;

describe("page publique de conformité : obligations localisées", () => {
  it("porte les cinq obligations dans les 18 langues", () => {
    for (const locale of LOCALES) {
      const obligations = catalogueInvite(locale.code).conformitePublique
        .obligations;
      expect(Object.keys(obligations).sort(), locale.code).toEqual([...CODES].sort());
      for (const code of CODES) {
        for (const champ of CHAMPS) {
          expect(
            obligations[code][champ].trim().length,
            `${locale.code}.${code}.${champ}`,
          ).toBeGreaterThan(1);
        }
      }
    }
  });

  it("garde le texte français aligné sur le domaine", () => {
    const obligations = catalogueInvite("fr").conformitePublique.obligations;
    for (const obligation of OBLIGATIONS_CONFORMITE) {
      expect(obligations[obligation.code]).toEqual({
        titre: obligation.titre,
        resume: obligation.resume,
        portee: obligation.portee,
      });
    }
  });

  it("ne laisse pas de texte français en repli dans les autres langues", () => {
    const source = catalogueInvite("fr").conformitePublique.obligations;
    for (const locale of LOCALES) {
      if (locale.code === "fr") continue;
      const obligations = catalogueInvite(locale.code).conformitePublique
        .obligations;
      for (const code of CODES) {
        for (const champ of CHAMPS) {
          expect(
            obligations[code][champ],
            `${locale.code}.${code}.${champ}`,
          ).not.toBe(source[code][champ]);
        }
      }
    }
  });

  it("sert la langue demandée et se replie sur le français", () => {
    expect(traductionsConformitePublique("en").obligations.enregistrement.titre).toBe(
      "Registration number with the town hall",
    );
    expect(traductionsConformitePublique("inconnue").obligations.taxe.titre).toBe(
      "Taxe de séjour",
    );
    expect(traductionsConformitePublique(null).obligations.police.titre).toBe(
      "Fiche individuelle de police des voyageurs étrangers",
    );
  });
});
