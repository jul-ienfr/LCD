import { describe, expect, it } from "vitest";
import { LOCALES } from "@/domain/langue";
import { CATALOGUES_INVITE } from "@/lib/i18n/catalogues/invite";
import { catalogueStaff } from "@/lib/i18n/catalogues/staff";

type Feuille = { cle: string; valeur: string };

function feuilles(valeur: unknown, prefixe = "", sortie: Feuille[] = []): Feuille[] {
  if (typeof valeur === "string") {
    sortie.push({ cle: prefixe, valeur });
    return sortie;
  }
  if (Array.isArray(valeur)) {
    valeur.forEach((v, i) => feuilles(v, `${prefixe}[${i}]`, sortie));
    return sortie;
  }
  if (valeur && typeof valeur === "object") {
    for (const [cle, v] of Object.entries(valeur)) {
      feuilles(v, prefixe ? `${prefixe}.${cle}` : cle, sortie);
    }
  }
  return sortie;
}

/**
 * Chaînes de 40 caractères ou plus légitimement identiques au français :
 * termes techniques/marques ou pluriels invariants ou identiques dans la langue.
 */
const IDENTIQUES_AUTORISES = new Set([
  "staff:de:acces.sessions",
  "staff:en:acces.sessions",
  "staff:en:support.resume",
  "staff:en:integrations.webhooks",
  "staff:es:integrations.webhooks",
  "staff:hi:integrations.webhooks",
  "staff:nl:integrations.webhooks",
  "staff:pt:support.resume",
  "staff:pt:integrations.webhooks",
  "staff:ur:integrations.webhooks",
]);

const SURFACES = [
  {
    nom: "invite",
    catalogue: (code: string) =>
      CATALOGUES_INVITE[code] as CataloguePartiel | undefined,
  },
  {
    nom: "staff",
    catalogue: (code: string) => catalogueStaff(code) as unknown,
  },
] as const;

type CataloguePartiel = Record<string, unknown>;

describe("intégrité des catalogues i18n (18 locales, 2 surfaces)", () => {
  it("a la même forme que le français et aucune valeur vide", () => {
    for (const { nom, catalogue } of SURFACES) {
      const fr = feuilles(catalogue("fr"));
      const clesFr = new Set(fr.map((f) => f.cle));
      for (const { code } of LOCALES) {
        const courant = feuilles(catalogue(code));
        expect(courant.length, `${nom}/${code}`).toBe(fr.length);
        const cles = new Set(courant.map((f) => f.cle));
        const manquantes = [...clesFr].filter((c) => !cles.has(c));
        const enTrop = [...cles].filter((c) => !clesFr.has(c));
        expect(manquantes, `manquantes ${nom}/${code}`).toEqual([]);
        expect(enTrop, `en trop ${nom}/${code}`).toEqual([]);
        const vides = courant.filter((f) => !f.valeur.trim()).map((f) => f.cle);
        expect(vides, `vides ${nom}/${code}`).toEqual([]);
      }
    }
  });

  it("n'affiche jamais une clé brute comme libellé", () => {
    const cleBrute = /^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9]+)+$/;
    for (const { nom, catalogue } of SURFACES) {
      for (const { code } of LOCALES) {
        const brutes = feuilles(catalogue(code))
          .filter((f) => cleBrute.test(f.valeur.trim()))
          .map((f) => `${f.cle}=${f.valeur}`);
        expect(brutes, `clés brutes ${nom}/${code}`).toEqual([]);
      }
    }
  });

  it("ne laisse pas de longue chaîne française non traduite", () => {
    for (const { nom, catalogue } of SURFACES) {
      const fr = new Map(feuilles(catalogue("fr")).map((f) => [f.cle, f.valeur]));
      for (const { code } of LOCALES) {
        if (code === "fr") continue;
        const fuites = feuilles(catalogue(code))
          .filter((f) => {
            const source = fr.get(f.cle);
            return (
              source !== undefined &&
              source === f.valeur &&
              source.trim().length >= 40 &&
              !IDENTIQUES_AUTORISES.has(`${nom}:${code}:${f.cle}`)
            );
          })
          .map((f) => `${f.cle}: ${f.valeur.slice(0, 100)}`);
        expect(fuites, `fuites ${nom}/${code}`).toEqual([]);
      }
    }
  });
});
