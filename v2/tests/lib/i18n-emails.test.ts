import { describe, expect, it } from "vitest";
import { CATALOGUES_INVITE } from "@/lib/i18n/catalogues/invite";
import { fr } from "@/lib/i18n/catalogues/invite/fr";
import { LOCALES } from "@/domain/langue";

function placeholders(texte: string): string[] {
  return [...texte.matchAll(/\{([a-zA-Z][a-zA-Z0-9_]*)/g)]
    .map((m) => m[1]!)
    .filter((nom) => nom !== "plural" && nom !== "select")
    .sort();
}

function branches(texte: string): string[] {
  return [...texte.matchAll(/(?:^|[\s{])(zero|one|two|few|many|other)\s*\{/g)]
    .map((m) => m[1]!)
    .sort();
}

const SECTIONS = ["emails", "emailsProprietaires", "facturePublique"] as const;

describe("sections d'e-mails des catalogues invité", () => {
  for (const section of SECTIONS) {
    const reference = fr[section] as Record<string, string>;
    for (const [code, catalogue] of Object.entries(CATALOGUES_INVITE)) {
      it(`${code}/${section} : clés, placeholders et pluriels`, () => {
        const emails = (catalogue as Record<string, Record<string, string> | undefined>)[
          section
        ];
        expect(emails, `${code}/${section}`).toBeDefined();
        if (!emails) return;
        expect(Object.keys(emails).sort()).toEqual(Object.keys(reference).sort());
        const locale = LOCALES.find((entree) => entree.code === code) ?? LOCALES[0]!;
        const regles = new Intl.PluralRules(locale.intl);
        const categories = [
          ...new Set(
            [0, 1, 2, 3, 5, 21, 22, 25, 30].map((n) => regles.select(n)),
          ),
        ];

        for (const cle of Object.keys(reference)) {
          const source = reference[cle]!;
          const cible = emails[cle];
          expect(typeof cible, `${code}/${section}.${cle}`).toBe("string");
          expect(cible!.trim(), `${code}/${section}.${cle}`).not.toBe("");
          expect(placeholders(cible!), `${code}/${section}.${cle}`).toEqual(
            placeholders(source),
          );
          if (branches(source).length > 0) {
            for (const categorie of categories) {
              expect(branches(cible!), `${code}/${section}.${cle}`).toContain(
                categorie,
              );
            }
          }
        }
      });
    }
  }
});
