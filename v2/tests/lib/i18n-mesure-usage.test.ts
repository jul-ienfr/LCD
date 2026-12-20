import { describe, expect, it } from "vitest";
import {
  CODE_AUTRES,
  LOCALES_VAGUE4,
  NATIONALITE_INCONNUE,
  SEUIL_ANONYMAT_DEFAUT,
  SEUIL_VAGUE4_POURCENT,
  agregerDistribution,
  agregerJournal,
  arrondir2,
  codesNationaliteVague4,
  distributionNationalites,
  estRequetePage,
  evaluerPorteVague4,
  extraireRequeteJournal,
  normaliserNationalite,
  partDe,
  partNationalitesVague4,
  partsParLocale,
  verdictPorteVague4,
} from "@/lib/i18n/mesure-usage";

describe("mesure d'usage des langues - agrégation (T002/T003)", () => {
  it("agrège, trie et calcule les parts arrondies", () => {
    const resultat = agregerDistribution([
      { code: "fr", nb: 2 },
      { code: "en", nb: 1 },
      { code: "fr", nb: 0 },
      { code: "de", nb: 0 },
      { code: "", nb: 4 },
      { code: "es", nb: Number.NaN },
      { code: "it", nb: -3 },
    ]);
    expect(resultat.total).toBe(3);
    expect(resultat.lignes).toEqual([
      { code: "fr", nb: 2, part: 66.67 },
      { code: "en", nb: 1, part: 33.33 },
    ]);
    expect(resultat.masquees).toBeNull();
  });

  it("trie par volume décroissant puis par code et gère le total nul", () => {
    const resultat = agregerDistribution([
      { code: "pt", nb: 1 },
      { code: "de", nb: 1 },
      { code: "en", nb: 2 },
    ]);
    expect(resultat.lignes.map((l) => l.code)).toEqual(["en", "de", "pt"]);
    expect(agregerDistribution([])).toEqual({ total: 0, lignes: [], masquees: null });
  });

  it("filtre sur les locales disponibles", () => {
    const resultat = agregerDistribution(
      [
        { code: "de", nb: 2 },
        { code: "en", nb: 1 },
        { code: "pl", nb: 3 },
      ],
      { disponibles: ["en", "de"] },
    );
    expect(resultat.total).toBe(3);
    expect(resultat.lignes.map((l) => l.code)).toEqual(["de", "en"]);
  });

  it("regroupe les valeurs sous le seuil d'anonymat dans Autres", () => {
    const resultat = agregerDistribution(
      [
        { code: "FR", nb: 10 },
        { code: "DE", nb: 4 },
        { code: "BE", nb: 2 },
        { code: "LU", nb: 1 },
      ],
      { seuil: 5 },
    );
    expect(resultat.total).toBe(17);
    expect(resultat.lignes).toEqual([
      { code: "FR", nb: 10, part: 58.82 },
      { code: CODE_AUTRES, nb: 7, part: 41.18 },
    ]);
    expect(resultat.masquees).toEqual({ valeurs: 3, nb: 7 });
  });

  it("ne masque rien quand le seuil est désactivé ou aucun compte n'est sous le seuil", () => {
    const sansSeuil = agregerDistribution([{ code: "A", nb: 1 }, { code: "B", nb: 3 }]);
    expect(sansSeuil.lignes).toHaveLength(2);
    expect(sansSeuil.masquees).toBeNull();

    const auDessus = agregerDistribution([{ code: "A", nb: 5 }], { seuil: 5 });
    expect(auDessus.lignes).toEqual([{ code: "A", nb: 5, part: 100 }]);
    expect(auDessus.masquees).toEqual({ valeurs: 0, nb: 0 });
  });

  it("arrondit à deux décimales et gère la division par zéro", () => {
    expect(arrondir2(33.333333)).toBe(33.33);
    expect(arrondir2(66.666666)).toBe(66.67);
    expect(partDe(1, 3)).toBe(33.33);
    expect(partDe(1, 0)).toBe(0);
    expect(partDe(0, 10)).toBe(0);
  });

  it("convertit une distribution en table code vers part", () => {
    const parts = partsParLocale(
      agregerDistribution([
        { code: "fr", nb: 3 },
        { code: "en", nb: 1 },
      ]),
    );
    expect(parts).toEqual({ fr: 75, en: 25 });
  });

  it("publie les constantes de la porte de décision", () => {
    expect(SEUIL_VAGUE4_POURCENT).toBe(0.5);
    expect(SEUIL_ANONYMAT_DEFAUT).toBe(5);
    expect([...LOCALES_VAGUE4]).toEqual(["hi", "bn", "id", "ur"]);
  });
});

describe("mesure d'usage des langues - nationalités (T003)", () => {
  it("normalise la casse, les espaces et les accents", () => {
    expect(normaliserNationalite("  inde   du   nord ")).toBe("INDE DU NORD");
    expect(normaliserNationalite("Indonésie")).toBe("INDONÉSIE");
    expect(normaliserNationalite("")).toBe("");
  });

  it("associe les pays cibles aux locales de la vague 4", () => {
    expect(codesNationaliteVague4("hi")).toEqual(
      expect.arrayContaining(["IN", "INDE", "INDIA"]),
    );
    expect(codesNationaliteVague4("bn")).toEqual(
      expect.arrayContaining(["BD", "BANGLADESH"]),
    );
    expect(codesNationaliteVague4("id")).toEqual(
      expect.arrayContaining(["ID", "INDONÉSIE", "INDONESIA"]),
    );
    expect(codesNationaliteVague4("ur")).toEqual(
      expect.arrayContaining(["PK", "PAKISTAN"]),
    );
    expect(codesNationaliteVague4("fr")).toEqual([]);
  });

  it("agrège les variantes d'une même nationalité et applique le seuil d'anonymat", () => {
    const distribution = distributionNationalites(
      [
        { code: "Inde", nb: 2 },
        { code: "INDE", nb: 1 },
        { code: " inde ", nb: 2 },
        { code: "Belgique", nb: 2 },
        { code: "", nb: 1 },
      ],
      5,
    );
    expect(distribution.total).toBe(8);
    expect(distribution.lignes[0]).toEqual({ code: "INDE", nb: 5, part: 62.5 });
    expect(distribution.lignes.at(-1)?.code).toBe(CODE_AUTRES);
    expect(distribution.lignes.at(-1)?.nb).toBe(3);
    expect(distribution.masquees).toEqual({ valeurs: 2, nb: 3 });

    const avecInconnue = distributionNationalites([{ code: "  ", nb: 6 }], 5);
    expect(avecInconnue.lignes).toEqual([
      { code: NATIONALITE_INCONNUE, nb: 6, part: 100 },
    ]);
  });

  it("calcule la part des pays cibles avant masquage", () => {
    const entrees = [
      { code: "Inde", nb: 2 },
      { code: "IN", nb: 2 },
      { code: "INDIA", nb: 2 },
      { code: "France", nb: 10 },
      { code: "Indonésie", nb: 4 },
    ];
    expect(partNationalitesVague4(entrees, "hi")).toEqual({
      nb: 6,
      total: 20,
      part: 30,
    });
    expect(partNationalitesVague4(entrees, "id")).toEqual({
      nb: 4,
      total: 20,
      part: 20,
    });
    expect(partNationalitesVague4(entrees, "ur")).toEqual({
      nb: 0,
      total: 20,
      part: 0,
    });
    expect(partNationalitesVague4([], "hi")).toEqual({ nb: 0, total: 0, part: 0 });
  });
});

describe("mesure d'usage des langues - porte vague 4 (T110)", () => {
  it("prononce le verdict au seuil exact de 0,5 %", () => {
    expect(verdictPorteVague4(0.5)).toBe("au_dessus");
    expect(verdictPorteVague4(0.51)).toBe("au_dessus");
    expect(verdictPorteVague4(0.49)).toBe("en_dessous");
    expect(verdictPorteVague4(0)).toBe("en_dessous");
    expect(verdictPorteVague4(null)).toBe("indetermine");
    expect(verdictPorteVague4(undefined)).toBe("indetermine");
    expect(verdictPorteVague4(Number.NaN)).toBe("indetermine");
  });

  it("retourne les quatre locales de la vague 4, indéterminées sans donnée", () => {
    const verdicts = evaluerPorteVague4({});
    expect(verdicts.map((v) => v.code)).toEqual(["hi", "bn", "id", "ur"]);
    for (const verdict of verdicts) {
      expect(verdict.partMax).toBeNull();
      expect(verdict.source).toBeNull();
      expect(verdict.verdict).toBe("indetermine");
    }
  });

  it("retient la source la plus élevée pour chaque locale", () => {
    const verdicts = evaluerPorteVague4({
      reservations: { hi: 0.2, bn: 1.4, id: 0, ur: 0.1 },
      nationalites: { hi: 0.9, bn: 0.1, id: 0.5, ur: 0.49 },
      cookie: { hi: null, bn: 0.3, id: 0.05, ur: 0.77 },
      acceptLanguage: { hi: 0.1, bn: 0.2, id: 0.6, ur: 0.2 },
    });
    const parCode = Object.fromEntries(verdicts.map((v) => [v.code, v]));
    expect(parCode.hi).toEqual({
      code: "hi",
      partMax: 0.9,
      source: "nationalites",
      verdict: "au_dessus",
    });
    expect(parCode.bn).toEqual({
      code: "bn",
      partMax: 1.4,
      source: "reservations",
      verdict: "au_dessus",
    });
    expect(parCode.id).toEqual({
      code: "id",
      partMax: 0.6,
      source: "acceptLanguage",
      verdict: "au_dessus",
    });
    expect(parCode.ur).toEqual({
      code: "ur",
      partMax: 0.77,
      source: "cookie",
      verdict: "au_dessus",
    });
  });

  it("respecte un seuil personnalisé et ignore les valeurs non finies", () => {
    const verdicts = evaluerPorteVague4(
      { reservations: { hi: 1, bn: 2, id: Number.NaN, ur: null } },
      1.5,
    );
    const parCode = Object.fromEntries(verdicts.map((v) => [v.code, v]));
    expect(parCode.hi?.verdict).toBe("en_dessous");
    expect(parCode.bn?.verdict).toBe("au_dessus");
    expect(parCode.id?.verdict).toBe("indetermine");
    expect(parCode.ur?.verdict).toBe("indetermine");
  });
});

describe("mesure d'usage des langues - journaux HTTP (T002)", () => {
  const TS_12H = Math.floor(Date.UTC(2026, 11, 19, 12, 0, 0) / 1000);

  it("extrait les signaux d'une ligne JSON Caddy", () => {
    const ligne = JSON.stringify({
      ts: TS_12H + 0.5,
      status: 200,
      request: {
        uri: "/reserver?lang=pt-BR&x=1",
        headers: {
          "Accept-Language": ["de-DE,de;q=0.9,en;q=0.8"],
          Cookie: ["lcd_langue=pl; theme=dark"],
          Authorization: ["Bearer secret"],
        },
      },
    });
    expect(extraireRequeteJournal(ligne)).toEqual({
      chemin: "/reserver",
      parametreLangue: "pt-BR",
      acceptLanguage: "de-DE,de;q=0.9,en;q=0.8",
      cookieLangue: "pl",
      statut: 200,
      horodatage: (TS_12H + 0.5) * 1000,
    });
  });

  it("accepte les en-têtes en minuscules, plusieurs Cookie et un cookie encodé", () => {
    const ligne = JSON.stringify({
      request: {
        uri: "/aide?lang=de",
        headers: {
          "accept-language": "es-ES,es;q=0.9",
          cookie: ["autre=1", "lcd_langue=pt%2DBR"],
        },
      },
    });
    const signaux = extraireRequeteJournal(ligne);
    expect(signaux?.acceptLanguage).toBe("es-ES,es;q=0.9");
    expect(signaux?.cookieLangue).toBe("pt-BR");
    expect(signaux?.statut).toBeNull();
    expect(signaux?.horodatage).toBeNull();
  });

  it("lit le format combiné et son horodatage décalé", () => {
    const ligne =
      '127.0.0.1 - - [19/Dec/2026:22:00:00 +0100] "GET /hote/planning?lang=ja HTTP/2.0" 200 1234 "-" "UA"';
    expect(extraireRequeteJournal(ligne)).toEqual({
      chemin: "/hote/planning",
      parametreLangue: "ja",
      acceptLanguage: null,
      cookieLangue: null,
      statut: 200,
      horodatage: Date.UTC(2026, 11, 19, 21, 0, 0),
    });
  });

  it("rejette les lignes illisibles ou sans requête", () => {
    expect(extraireRequeteJournal("")).toBeNull();
    expect(extraireRequeteJournal("pas une ligne de journal")).toBeNull();
    expect(extraireRequeteJournal("{pas du json")).toBeNull();
    expect(extraireRequeteJournal("[]")).toBeNull();
    expect(extraireRequeteJournal('{"request":{}}')).toBeNull();
    expect(extraireRequeteJournal('{"request":{"uri":42}}')).toBeNull();
    expect(extraireRequeteJournal('"texte"')).toBeNull();
  });

  it("distingue les pages des ressources et des API", () => {
    expect(estRequetePage("/")).toBe(true);
    expect(estRequetePage("/reserver")).toBe(true);
    expect(estRequetePage("/hote/planning")).toBe(true);
    expect(estRequetePage("/site/mon-site/faq")).toBe(true);
    expect(estRequetePage("/_app/immutable/app.js")).toBe(false);
    expect(estRequetePage("/api/widget")).toBe(false);
    expect(estRequetePage("/.well-known/change-password")).toBe(false);
    expect(estRequetePage("/icons/icon-192.png")).toBe(false);
    expect(estRequetePage("/favicon.ico")).toBe(false);
    expect(estRequetePage("/robots.txt")).toBe(false);
    expect(estRequetePage("/sitemap.xml")).toBe(false);
    expect(estRequetePage("/manifest.webmanifest")).toBe(false);
    expect(estRequetePage("/sw.js")).toBe(false);
    expect(estRequetePage("/photo.jpg")).toBe(false);
    expect(estRequetePage("")).toBe(false);
  });

  it("agrège les trois sources sur les seules requêtes de page retenues", () => {
    const caddy = (donnees: {
      ts?: number;
      status?: number;
      uri: string;
      headers?: Record<string, string | string[]>;
    }) =>
      JSON.stringify({
        ts: donnees.ts,
        status: donnees.status ?? 200,
        request: { uri: donnees.uri, headers: donnees.headers ?? {} },
      });
    const lignes = [
      caddy({
        ts: TS_12H,
        uri: "/reserver?lang=pt-BR",
        headers: {
          "Accept-Language": ["de-DE,de;q=0.9"],
          Cookie: ["lcd_langue=pl; theme=dark"],
        },
      }),
      caddy({
        ts: TS_12H + 3600,
        uri: "/aide",
        headers: { "accept-language": "en-GB,en;q=0.9", cookie: "lcd_langue=de" },
      }),
      caddy({
        ts: TS_12H + 7200,
        uri: "/hote/planning?lang=xx",
        headers: { "accept-language": "*" },
      }),
      caddy({ ts: TS_12H + 10800, uri: "/_app/immutable/app.js?lang=ja" }),
      caddy({ ts: TS_12H + 14400, uri: "/api/widget?lang=ja" }),
      caddy({ ts: TS_12H + 18000, status: 404, uri: "/inconnue?lang=ja" }),
      "pas une ligne",
      caddy({ ts: TS_12H - 26 * 3600, uri: "/tarifs?lang=ja" }),
      '127.0.0.1 - - [19/Dec/2026:18:00:00 +0000] "GET /faq?lang=ja HTTP/1.1" 200 42 "-" "UA"',
      "",
      caddy({
        ts: TS_12H + 25200,
        status: 302,
        uri: "/retour?lang=es",
        headers: {
          "accept-language": ["zh-TW,zh;q=0.8"],
          Cookie: ["lcd_langue=PT_br"],
        },
      }),
    ];

    const resultat = agregerJournal(lignes, {
      depuis: Date.UTC(2026, 11, 19, 0, 0, 0),
      jusqua: Date.UTC(2026, 11, 19, 23, 59, 59),
    });
    expect(resultat.lignesLues).toBe(9);
    expect(resultat.requetes).toBe(5);
    expect(resultat.ignorees).toBe(5);
    expect(resultat.parametre).toEqual({
      total: 3,
      lignes: [
        { code: "es", nb: 1, part: 33.33 },
        { code: "ja", nb: 1, part: 33.33 },
        { code: "pt", nb: 1, part: 33.33 },
      ],
      masquees: null,
    });
    expect(resultat.cookie.lignes.map((l) => l.code)).toEqual(["de", "pl", "pt"]);
    expect(resultat.acceptLanguage.lignes.map((l) => l.code)).toEqual([
      "de",
      "en",
      "zh-CN",
    ]);
  });

  it("sans période, garde toutes les pages reconnues et respecte les locales disponibles", () => {
    const lignes = [
      JSON.stringify({
        ts: TS_12H - 26 * 3600,
        status: 200,
        request: { uri: "/tarifs?lang=ja", headers: { cookie: "lcd_langue=de" } },
      }),
      JSON.stringify({
        ts: TS_12H,
        status: 200,
        request: { uri: "/reserver?lang=en", headers: { "accept-language": "pl-PL" } },
      }),
      JSON.stringify({ request: { uri: "/aide?lang=en" } }),
    ];
    const complet = agregerJournal(lignes);
    expect(complet.requetes).toBe(3);
    expect(complet.parametre.total).toBe(3);
    expect(complet.cookie.total).toBe(1);
    expect(complet.acceptLanguage.total).toBe(1);

    const restreint = agregerJournal(lignes, { disponibles: ["en", "fr"] });
    expect(restreint.requetes).toBe(3);
    expect(restreint.parametre.total).toBe(2);
    expect(restreint.parametre.lignes).toEqual([{ code: "en", nb: 2, part: 100 }]);
    expect(restreint.cookie.total).toBe(0);
    expect(restreint.acceptLanguage.total).toBe(0);
  });

  it("ignore une ligne sans horodatage dès qu'une période est demandée", () => {
    const ligne = JSON.stringify({
      request: { uri: "/?lang=de", headers: { "accept-language": "de-DE" } },
    });
    expect(agregerJournal([ligne]).requetes).toBe(1);
    expect(agregerJournal([ligne], { depuis: 0 }).requetes).toBe(0);
    expect(agregerJournal([ligne], { depuis: 0 }).ignorees).toBe(1);
  });
});
