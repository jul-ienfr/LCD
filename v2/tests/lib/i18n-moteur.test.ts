import { describe, expect, it } from "vitest";
import {
  dirDe,
  depuisAcceptLanguage,
  normaliserCode,
} from "@/domain/langue";
import { formaterMessage } from "@/lib/i18n/message";
import { resoudreLangue } from "@/lib/i18n/resoudre";
import { fr } from "@/lib/i18n/catalogues/invite/fr";
import { pt } from "@/lib/i18n/catalogues/invite/pt";
import { pl } from "@/lib/i18n/catalogues/invite/pl";
import { ru } from "@/lib/i18n/catalogues/invite/ru";

function cles(valeur: unknown, prefixe = ""): string[] {
  if (typeof valeur === "string") return [prefixe];
  if (Array.isArray(valeur)) {
    return valeur.flatMap((v, i) => cles(v, `${prefixe}[${i}]`));
  }
  if (valeur && typeof valeur === "object") {
    return Object.entries(valeur).flatMap(([cle, v]) =>
      cles(v, prefixe ? `${prefixe}.${cle}` : cle),
    );
  }
  return [prefixe];
}

describe("formaterMessage (ICU réduit)", () => {
  it("interpole une valeur simple", () => {
    expect(formaterMessage("Jusqu’à {occupants} personnes", { occupants: 4 })).toBe(
      "Jusqu’à 4 personnes",
    );
  });

  it("gère les pluriels polonais (one/few/many)", () => {
    const message = "{n, plural, one {# noc} few {# noce} many {# nocy} other {# nocy}}";
    expect(formaterMessage(message, { n: 1 }, "pl-PL")).toBe("1 noc");
    expect(formaterMessage(message, { n: 2 }, "pl-PL")).toBe("2 noce");
    expect(formaterMessage(message, { n: 3 }, "pl-PL")).toBe("3 noce");
    expect(formaterMessage(message, { n: 5 }, "pl-PL")).toBe("5 nocy");
    expect(formaterMessage(message, { n: 21 }, "pl-PL")).toBe("21 nocy");
    expect(formaterMessage(message, { n: 22 }, "pl-PL")).toBe("22 noce");
  });

  it("gère les pluriels français et anglais (one/other)", () => {
    const francais = "{n, plural, one {# nuit} other {# nuits}}";
    expect(formaterMessage(francais, { n: 1 }, "fr-FR")).toBe("1 nuit");
    expect(formaterMessage(francais, { n: 2 }, "fr-FR")).toBe("2 nuits");
    expect(formaterMessage(francais, { n: 5 }, "fr-FR")).toBe("5 nuits");
    expect(formaterMessage(francais, { n: 21 }, "fr-FR")).toBe("21 nuits");

    const anglais = "{n, plural, one {# night} other {# nights}}";
    expect(formaterMessage(anglais, { n: 1 }, "en-GB")).toBe("1 night");
    expect(formaterMessage(anglais, { n: 2 }, "en-GB")).toBe("2 nights");
    expect(formaterMessage(anglais, { n: 5 }, "en-GB")).toBe("5 nights");
    expect(formaterMessage(anglais, { n: 21 }, "en-GB")).toBe("21 nights");
  });

  it("gère les pluriels russes, ukrainiens et arabes", () => {
    const russe = "{n, plural, one {# ночь} few {# ночи} many {# ночей} other {# ночи}}";
    expect(formaterMessage(russe, { n: 1 }, "ru-RU")).toBe("1 ночь");
    expect(formaterMessage(russe, { n: 2 }, "ru-RU")).toBe("2 ночи");
    expect(formaterMessage(russe, { n: 5 }, "ru-RU")).toBe("5 ночей");
    expect(formaterMessage(russe, { n: 21 }, "ru-RU")).toBe("21 ночь");

    const ukrainien = "{n, plural, one {# ніч} few {# ночі} many {# ночей} other {# ночі}}";
    expect(formaterMessage(ukrainien, { n: 1 }, "uk-UA")).toBe("1 ніч");
    expect(formaterMessage(ukrainien, { n: 2 }, "uk-UA")).toBe("2 ночі");
    expect(formaterMessage(ukrainien, { n: 5 }, "uk-UA")).toBe("5 ночей");
    expect(formaterMessage(ukrainien, { n: 21 }, "uk-UA")).toBe("21 ніч");

    const arabe = "{n, plural, zero {لا ليال} one {ليلة واحدة} two {ليلتان} few {# ليال} many {# ليلة} other {# ليلة}}";
    expect(formaterMessage(arabe, { n: 0 }, "ar")).toBe("لا ليال");
    expect(formaterMessage(arabe, { n: 1 }, "ar")).toBe("ليلة واحدة");
    expect(formaterMessage(arabe, { n: 2 }, "ar")).toBe("ليلتان");
    expect(formaterMessage(arabe, { n: 3 }, "ar")).toBe("3 ليال");
    expect(formaterMessage(arabe, { n: 11 }, "ar")).toBe("11 ليلة");
    expect(formaterMessage(arabe, { n: 21 }, "ar")).toBe("21 ليلة");
    expect(formaterMessage(arabe, { n: 100 }, "ar")).toBe("100 ليلة");
  });

  it("formate les nombres et les dates selon la locale", () => {
    expect(formaterMessage("{n, number}", { n: 1234.5 }, "fr-FR")).toMatch(/1\s?234,5/);
    expect(formaterMessage("{n, number}", { n: 1234.5 }, "en-GB")).toBe("1,234.5");
    const date = formaterMessage("{d, date, short}", { d: new Date("2026-12-06T12:00:00Z") }, "de-DE");
    expect(date).toContain("06.12");
  });

  it("laisse le placeholder visible si la valeur manque", () => {
    expect(formaterMessage("Bonjour {nom}", {})).toBe("Bonjour {nom}");
  });
});

describe("normaliserCode", () => {
  it("replie les variantes régionales", () => {
    expect(normaliserCode("pt-BR")).toBe("pt");
    expect(normaliserCode("pt-PT")).toBe("pt");
    expect(normaliserCode("en-US")).toBe("en");
    expect(normaliserCode("zh-TW")).toBe("zh-CN");
    expect(normaliserCode("ZH-cn")).toBe("zh-CN");
  });

  it("refuse un code inconnu", () => {
    expect(normaliserCode("xx")).toBeNull();
    expect(normaliserCode(null)).toBeNull();
  });
});

describe("résolution de langue", () => {
  const disponibles = ["fr", "en", "de", "pt", "ar"] as const;

  it("respecte ?lang= puis le cookie puis Accept-Language", () => {
    expect(
      resoudreLangue({
        parametre: "de",
        cookie: "pt",
        acceptLanguage: "ar",
        disponibles,
      }),
    ).toBe("de");
    expect(
      resoudreLangue({ cookie: "pt", acceptLanguage: "ar", disponibles }),
    ).toBe("pt");
    expect(
      resoudreLangue({ acceptLanguage: "ar,en;q=0.8", disponibles }),
    ).toBe("ar");
    expect(resoudreLangue({ disponibles })).toBe("fr");
  });

  it("ignore une langue non servie", () => {
    expect(
      resoudreLangue({ parametre: "ja", cookie: "ja", disponibles }),
    ).toBe("fr");
  });

  it("lit Accept-Language par qualité décroissante", () => {
    expect(depuisAcceptLanguage("fr;q=0.2, en;q=0.9, de;q=0.5", disponibles)).toBe("en");
  });
});

describe("registre et catalogues", () => {
  it("marque l’arabe et l’ourdou comme RTL", () => {
    expect(dirDe("ar")).toBe("rtl");
    expect(dirDe("ur")).toBe("rtl");
    expect(dirDe("fr")).toBe("ltr");
  });

  it("garde la même forme de clés pour pt, pl et ru", () => {
    const reference = cles(fr);
    expect(cles(pt)).toEqual(reference);
    expect(cles(pl)).toEqual(reference);
    expect(cles(ru)).toEqual(reference);
  });
});


describe("catalogues staff — pluriels corrigés", () => {
  it("rend les messages d'audit anglais au singulier et au pluriel", async () => {
    const { en } = await import("@/lib/i18n/catalogues/staff/en");
    expect(formaterMessage(en.audit.messagePurge, { n: 1, j: 30 }, "en-GB")).toBe(
      "1 entry older than 30 days deleted",
    );
    expect(formaterMessage(en.audit.messagePurge, { n: 3, j: 30 }, "en-GB")).toBe(
      "3 entries older than 30 days deleted",
    );
    expect(formaterMessage(en.audit.messageAnciennes, { n: 2 }, "en-GB")).toBe(
      "2 entries exceed this duration",
    );
  });

  it("rend l'expiration et les comptes allemands et italiens", async () => {
    const { de } = await import("@/lib/i18n/catalogues/staff/de");
    const { it } = await import("@/lib/i18n/catalogues/staff/it");
    const { en } = await import("@/lib/i18n/catalogues/staff/en");
    expect(formaterMessage(de.administration.rcExpireDans, { jours: 1 }, "de-DE")).toBe(
      "läuft in 1 Tag ab",
    );
    expect(formaterMessage(de.administration.rcExpireDans, { jours: 7 }, "de-DE")).toBe(
      "läuft in 7 Tagen ab",
    );
    expect(formaterMessage(it.administration.rcExpireDans, { jours: 1 }, "it-IT")).toBe(
      "scade tra 1 giorno",
    );
    expect(formaterMessage(it.administration.rcExpireDans, { jours: 7 }, "it-IT")).toBe(
      "scade tra 7 giorni",
    );
    expect(formaterMessage(de.planning.nuits, { n: 2 }, "de-DE")).toBe("2 Nächte");
    expect(formaterMessage(de.compta.sejours, { n: 2 }, "de-DE")).toBe("2 Aufenthalte");
    expect(formaterMessage(de.compta.nbFactures, { n: 2 }, "de-DE")).toBe("2 Rechnungen");
    expect(formaterMessage(it.planning.nuits, { n: 2 }, "it-IT")).toBe("2 notti");
    expect(formaterMessage(it.compta.sejours, { n: 2 }, "it-IT")).toBe("2 soggiorni");
    expect(formaterMessage(it.compta.nbFactures, { n: 2 }, "it-IT")).toBe("2 fatture");
    expect(formaterMessage(de.compta.nbPaiements, { n: 2 }, "de-DE")).toBe("2 Zahlungen");
    expect(formaterMessage(it.compta.nbPaiements, { n: 2 }, "it-IT")).toBe("2 pagamenti");
    expect(formaterMessage(de.perimetre.membres, { nombre: 2 }, "de-DE")).toBe("2 Mitglieder");
    expect(formaterMessage(de.perimetre.logementsDroits, { nombre: 2 }, "de-DE")).toBe(
      "2 Unterkünfte",
    );
    expect(formaterMessage(it.perimetre.membres, { nombre: 2 }, "it-IT")).toBe("2 membri");
    expect(formaterMessage(it.perimetre.logementsDroits, { nombre: 2 }, "it-IT")).toBe(
      "2 alloggi",
    );
    expect(formaterMessage(de.planning.voyageurCount, { n: 2 }, "de-DE")).toBe("2 Gäste");
    expect(formaterMessage(it.planning.voyageurCount, { n: 2 }, "it-IT")).toBe("2 viaggiatori");
    expect(formaterMessage(de.relation.donDans, { jours: 2 }, "de-DE")).toBe(
      "Spende in 2 Tagen möglich.",
    );
    expect(formaterMessage(it.relation.donDans, { jours: 2 }, "it-IT")).toBe(
      "Donazione possibile tra 2 giorni.",
    );
    expect(formaterMessage(en.perimetre.logementsDroits, { nombre: 2 }, "en-GB")).toBe(
      "2 properties",
    );
  });
});
