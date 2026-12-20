/**
 * Sections invité des pages voyageur à jeton signé : contrat, questionnaire,
 * fiche de police, rapport partagé, et pages du site public.
 *
 * La parité et les placeholders sont contrôlés par les scripts i18n ; ici on
 * vérifie ce que les scripts ne regardent pas : le nombre de clauses du
 * contrat, des libellés réellement traduits (pas de repli français) et le
 * rendu des pluriels dans plusieurs langues.
 */
import { describe, expect, it } from "vitest";
import { LOCALES } from "@/domain/langue";
import { catalogueInvite } from "@/lib/i18n/catalogues/invite";
import { formaterMessage } from "@/lib/i18n/message";

const SECTIONS = [
  "contrat",
  "questionnaire",
  "police",
  "partage",
  "sitePages",
  "guide",
] as const;

describe("sections invité des liens voyageur", () => {
  it("existe dans les 18 langues, avec les mêmes clés", () => {
    const reference = Object.keys(catalogueInvite("fr").contrat).sort();
    for (const locale of LOCALES) {
      const catalogue = catalogueInvite(locale.code);
      for (const section of SECTIONS) {
        expect(
          Object.keys(catalogue[section]).length,
          `${locale.code}.${section}`,
        ).toBeGreaterThan(0);
      }
      expect(Object.keys(catalogue.contrat).sort(), locale.code).toEqual(reference);
      expect(catalogue.contrat.clauses.length, locale.code).toBe(5);
      for (const clause of catalogue.contrat.clauses) {
        expect(clause.trim().length, locale.code).toBeGreaterThan(10);
      }
      expect(catalogue.commun.piedConformite.trim().length, locale.code).toBeGreaterThan(1);
    }
  });

  it("ne laisse pas le français sur les titres voyageur", () => {
    for (const locale of LOCALES) {
      if (locale.code === "fr") continue;
      const catalogue = catalogueInvite(locale.code);
      expect(catalogue.police.titre, locale.code).not.toBe("Fiche de police");
      expect(catalogue.partage.surtitre, locale.code).not.toBe("Rapport partagé");
      expect(catalogue.questionnaire.surtitre, locale.code).not.toBe(
        "Questionnaire de séjour",
      );
      expect(catalogue.sitePages.blogTitre, locale.code).not.toBe(
        "Idées et conseils de séjour",
      );
      expect(catalogue.guide.messageTitre, locale.code).not.toBe(
        "Écrire à l'hôte",
      );
      expect(catalogue.guide.infosTitre, locale.code).not.toBe(
        "Informations pratiques",
      );
    }
  });

  it("rend les pluriels des pages voyageur dans la langue demandée", () => {
    const resume = catalogueInvite("fr").questionnaire.sejourResume;
    expect(
      formaterMessage(resume, { debut: "1", fin: "3", voyageurs: 3 }, "fr-FR"),
    ).toContain("3 voyageurs");
    expect(
      formaterMessage(resume, { debut: "1", fin: "2", voyageurs: 1 }, "fr-FR"),
    ).toContain("1 voyageur");

    const fichesPl = catalogueInvite("pl").police.fichesRecues;
    expect(
      formaterMessage(fichesPl, { recues: 1, total: 4 }, "pl-PL"),
    ).toContain("4");
    const fichesAr = catalogueInvite("ar").police.fichesRecues;
    expect(
      formaterMessage(fichesAr, { recues: 2, total: 3 }, "ar"),
    ).toContain("3");
  });
});
