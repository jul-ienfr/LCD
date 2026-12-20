import { describe, expect, it } from "vitest";
import {
  appliquerReglesPrix,
  appliquerRemiseSejourTarifs,
  choisirRegleLastMinute,
  choisirRemiseSejour,
} from "@/application/prix-effectifs";
import type {
  RegleGapNight,
  RegleLastMinute,
  RegleRemiseSejour,
  Saison,
} from "@/domain/tarification";

const AUJOURDHUI = "2026-12-01";
const LOGEMENT = "log-1";

const saison: Saison = {
  id: "s1",
  logementId: LOGEMENT,
  nom: "Noël",
  debut: "2026-12-01",
  fin: "2026-12-10",
  prixNuitCentimes: 12_000,
  priorite: 1,
};

function lastMinute(partiel: Partial<RegleLastMinute> = {}): RegleLastMinute {
  return {
    id: "lm",
    logementId: null,
    joursAvant: 7,
    remiseBp: 1_000,
    actif: true,
    ...partiel,
  };
}

function gap(partiel: Partial<RegleGapNight> = {}): RegleGapNight {
  return {
    id: "gap",
    logementId: null,
    nuitsMax: 2,
    remiseBp: 2_000,
    actif: true,
    ...partiel,
  };
}

function remise(partiel: Partial<RegleRemiseSejour> = {}): RegleRemiseSejour {
  return {
    id: "r",
    logementId: null,
    nuitsMin: 3,
    remiseBp: 1_000,
    actif: true,
    ...partiel,
  };
}

describe("choisirRegleLastMinute", () => {
  it("ne retient que les règles actives dans leur fenêtre", () => {
    expect(
      choisirRegleLastMinute([lastMinute({ actif: false })], "2026-12-03", LOGEMENT, AUJOURDHUI),
    ).toBeNull();
    expect(
      choisirRegleLastMinute([lastMinute()], "2026-11-30", LOGEMENT, AUJOURDHUI),
    ).toBeNull();
    expect(
      choisirRegleLastMinute([lastMinute()], "2026-12-09", LOGEMENT, AUJOURDHUI),
    ).toBeNull();
    expect(
      choisirRegleLastMinute([lastMinute()], "2026-12-08", LOGEMENT, AUJOURDHUI)?.id,
    ).toBe("lm");
  });

  it("privilégie le logement puis la fenêtre la plus courte", () => {
    const globale = lastMinute({ id: "globale", joursAvant: 3 });
    const logement = lastMinute({ id: "logement", logementId: LOGEMENT, joursAvant: 7 });
    const courte = lastMinute({ id: "courte", logementId: LOGEMENT, joursAvant: 2 });
    expect(
      choisirRegleLastMinute([globale, logement], "2026-12-03", LOGEMENT, AUJOURDHUI)?.id,
    ).toBe("logement");
    expect(
      choisirRegleLastMinute([globale, logement, courte], "2026-12-03", LOGEMENT, AUJOURDHUI)?.id,
    ).toBe("courte");
    const globaleCourte = lastMinute({ id: "globale-courte", joursAvant: 2 });
    expect(
      choisirRegleLastMinute([globale, globaleCourte], "2026-12-02", "autre-logement", AUJOURDHUI)?.id,
    ).toBe("globale-courte");
  });
});

describe("appliquerReglesPrix", () => {
  const tarifs = [
    { date: "2026-12-01", prixCentimes: 10_000 },
    { date: "2026-12-02", prixCentimes: 10_000 },
    { date: "2026-12-03", prixCentimes: 10_000 },
    { date: "2026-12-04", prixCentimes: 10_000 },
    { date: "2026-12-05", prixCentimes: 10_000 },
  ];

  it("rend une copie inchangée sans aucune règle", () => {
    const resultat = appliquerReglesPrix(tarifs, {
      saisons: [],
      reglesLastMinute: [],
      logementId: LOGEMENT,
      aujourdHui: AUJOURDHUI,
    });
    expect(resultat).toEqual(tarifs);
    expect(resultat).not.toBe(tarifs);
  });

  it("rend une liste vide même avec des règles de gap", () => {
    expect(
      appliquerReglesPrix([], {
        saisons: [],
        reglesLastMinute: [],
        reglesGap: [gap()],
        occupations: [{ debut: "2026-11-30", fin: "2026-12-02" }],
        logementId: LOGEMENT,
        aujourdHui: AUJOURDHUI,
      }),
    ).toEqual([]);
  });

  it("applique saison, last-minute puis plancher", () => {
    const resultat = appliquerReglesPrix(tarifs, {
      saisons: [saison],
      reglesLastMinute: [lastMinute({ remiseBp: 5_000 })],
      plancherCentimes: 9_000,
      logementId: LOGEMENT,
      aujourdHui: AUJOURDHUI,
    });
    const jour = resultat.find((tarif) => tarif.date === "2026-12-01");
    expect(jour?.prixCentimes).toBe(9_000);
    expect(jour?.detail?.some((etape) => etape.startsWith("saison"))).toBe(true);
    expect(jour?.detail?.some((etape) => etape.startsWith("last-minute"))).toBe(true);
    expect(jour?.detail?.some((etape) => etape.startsWith("plancher"))).toBe(true);
  });

  it("n'applique un gap qu'avec des occupations connues", () => {
    const occupations = [
      { debut: "2026-11-30", fin: "2026-12-02" },
      { debut: "2026-12-04", fin: "2026-12-06" },
    ];
    const sans = appliquerReglesPrix(tarifs, {
      saisons: [],
      reglesLastMinute: [],
      reglesGap: [gap()],
      logementId: LOGEMENT,
      aujourdHui: AUJOURDHUI,
    });
    expect(sans.find((t) => t.date === "2026-12-02")?.prixCentimes).toBe(10_000);

    const avec = appliquerReglesPrix(tarifs, {
      saisons: [],
      reglesLastMinute: [],
      reglesGap: [gap()],
      occupations,
      logementId: LOGEMENT,
      aujourdHui: AUJOURDHUI,
    });
    const gapJour = avec.find((t) => t.date === "2026-12-02");
    expect(gapJour?.prixCentimes).toBe(8_000);
    expect(gapJour?.detail?.some((etape) => etape.startsWith("gap night"))).toBe(true);
  });

  it("choisit la règle de gap la plus petite quand plusieurs couvrent la date", () => {
    const resultat = appliquerReglesPrix(tarifs, {
      saisons: [],
      reglesLastMinute: [],
      reglesGap: [gap({ id: "large", nuitsMax: 3, remiseBp: 1_000 }), gap({ id: "petit", nuitsMax: 2, remiseBp: 3_000 })],
      occupations: [
        { debut: "2026-11-30", fin: "2026-12-02" },
        { debut: "2026-12-04", fin: "2026-12-06" },
      ],
      logementId: LOGEMENT,
      aujourdHui: AUJOURDHUI,
    });
    // 3 000 bp = 30 % sur 10 000 → 7 000.
    expect(resultat.find((t) => t.date === "2026-12-02")?.prixCentimes).toBe(7_000);

    // Ordre inverse : la grande règle arrive après la petite et ne l'écrase pas.
    const inverse = appliquerReglesPrix(tarifs, {
      saisons: [],
      reglesLastMinute: [],
      reglesGap: [gap({ id: "petit", nuitsMax: 2, remiseBp: 3_000 }), gap({ id: "large", nuitsMax: 3, remiseBp: 1_000 })],
      occupations: [
        { debut: "2026-11-30", fin: "2026-12-02" },
        { debut: "2026-12-04", fin: "2026-12-06" },
      ],
      logementId: LOGEMENT,
      aujourdHui: AUJOURDHUI,
    });
    expect(inverse.find((t) => t.date === "2026-12-02")?.prixCentimes).toBe(7_000);
  });

  it("ignore les règles de gap inactives", () => {
    const resultat = appliquerReglesPrix(tarifs, {
      saisons: [],
      reglesLastMinute: [],
      reglesGap: [gap({ actif: false })],
      occupations: [
        { debut: "2026-11-30", fin: "2026-12-02" },
        { debut: "2026-12-04", fin: "2026-12-06" },
      ],
      logementId: LOGEMENT,
      aujourdHui: AUJOURDHUI,
    });
    expect(resultat.find((t) => t.date === "2026-12-02")?.prixCentimes).toBe(10_000);
  });
});

describe("remise long séjour", () => {
  it("choisit le palier le plus haut puis la remise la plus forte", () => {
    expect(choisirRemiseSejour([], 5)).toBeNull();
    expect(choisirRemiseSejour([remise({ actif: false })], 5)).toBeNull();
    const resultat = choisirRemiseSejour(
      [
        remise({ id: "court", nuitsMin: 3, remiseBp: 1_000 }),
        remise({ id: "long", nuitsMin: 7, remiseBp: 1_500 }),
        remise({ id: "long-fort", nuitsMin: 7, remiseBp: 2_000 }),
      ],
      8,
    );
    expect(resultat?.id).toBe("long-fort");
  });

  it("applique la remise sans passer sous le plancher", () => {
    const tarifs = [{ date: "2026-12-01", prixCentimes: 10_000 }];
    expect(appliquerRemiseSejourTarifs(tarifs, 7, null)).toEqual(tarifs);
    expect(appliquerRemiseSejourTarifs(tarifs, 7, null)).not.toBe(tarifs);

    const applique = appliquerRemiseSejourTarifs(
      tarifs,
      7,
      remise({ nuitsMin: 7, remiseBp: 5_000 }),
      6_000,
    );
    expect(applique[0]?.prixCentimes).toBe(6_000);
  });
});
