import { describe, expect, it } from "vitest";
import {
  appliquerGapNight,
  appliquerLastMinute,
  appliquerPrixCanal,
  appliquerRemiseSejour,
  calculerPrixNuit,
  saisonApplicable,
  type Saison,
} from "@/domain/tarification";

function saison(partiel: Partial<Saison> = {}): Saison {
  return {
    id: "s1",
    logementId: "l1",
    nom: "Haute",
    debut: "2027-07-01",
    fin: "2027-09-01",
    prixNuitCentimes: 18_000,
    priorite: 0,
    ...partiel,
  };
}

describe("saisonApplicable", () => {
  it("applique la saison sur [début, fin[", () => {
    expect(saisonApplicable([saison()], "2027-06-30", "l1")).toBeNull();
    expect(saisonApplicable([saison()], "2027-07-01", "l1")?.id).toBe("s1");
    expect(saisonApplicable([saison()], "2027-08-31", "l1")?.id).toBe("s1");
    expect(saisonApplicable([saison()], "2027-09-01", "l1")).toBeNull();
  });

  it("préfère la priorité la plus haute", () => {
    const basse = saison({ id: "basse", priorite: 0 });
    const haute = saison({ id: "haute", priorite: 10, prixNuitCentimes: 24_000 });
    expect(saisonApplicable([basse, haute], "2027-07-10", "l1")?.id).toBe(
      "haute",
    );
  });

  it("préfère le logement au global à priorité égale", () => {
    const global = saison({ id: "global", logementId: null });
    const local = saison({ id: "local", logementId: "l1" });
    expect(saisonApplicable([global, local], "2027-07-10", "l1")?.id).toBe(
      "local",
    );
  });

  it("ignore une saison d'un autre logement", () => {
    expect(
      saisonApplicable([saison({ logementId: "l2" })], "2027-07-10", "l1"),
    ).toBeNull();
  });
});

describe("appliquerPrixCanal", () => {
  it("ajuste en points de base", () => {
    expect(appliquerPrixCanal(10_000, { mode: "regle", valeur: 500 })).toBe(
      10_500,
    );
    expect(appliquerPrixCanal(10_000, { mode: "regle", valeur: -1_000 })).toBe(
      9_000,
    );
  });

  it("impose un prix fixe positif", () => {
    expect(appliquerPrixCanal(10_000, { mode: "fixe", valeur: 15_000 })).toBe(
      15_000,
    );
    expect(appliquerPrixCanal(10_000, { mode: "fixe", valeur: 0 })).toBe(
      10_000,
    );
  });

  it("ne change rien sans règle et borne les extrêmes", () => {
    expect(appliquerPrixCanal(10_000, null)).toBe(10_000);
    expect(appliquerPrixCanal(10_000, { mode: "regle", valeur: -99_999 })).toBe(
      1_000,
    );
  });
});

describe("appliquerLastMinute", () => {
  const regle = {
    id: "r1",
    logementId: "l1",
    joursAvant: 7,
    remiseBp: 1_500,
    actif: true,
  };

  it("applique la remise dans la fenêtre seulement", () => {
    expect(appliquerLastMinute(10_000, "2026-12-10", "2026-12-06", regle)).toBe(
      8_500,
    );
    expect(appliquerLastMinute(10_000, "2026-12-13", "2026-12-06", regle)).toBe(
      8_500,
    );
    expect(appliquerLastMinute(10_000, "2026-12-14", "2026-12-06", regle)).toBe(
      10_000,
    );
  });

  it("ne touche jamais une nuit passée ou une règle inactive", () => {
    expect(appliquerLastMinute(10_000, "2026-12-05", "2026-12-06", regle)).toBe(
      10_000,
    );
    expect(
      appliquerLastMinute(10_000, "2026-12-10", "2026-12-06", {
        ...regle,
        actif: false,
      }),
    ).toBe(10_000);
  });
});

describe("calculerPrixNuit", () => {
  it("applique l'ordre base → saison → canal → last-minute → plancher", () => {
    const detail = calculerPrixNuit({
      date: "2027-07-10",
      baseCentimes: 10_000,
      logementId: "l1",
      saisons: [saison()],
      regleCanal: { mode: "regle", valeur: 1_000 },
      regleLastMinute: {
        id: "r1",
        logementId: "l1",
        joursAvant: 30,
        remiseBp: 1_000,
        actif: false,
      },
      aujourdHui: "2027-07-01",
      plancherCentimes: 12_000,
    });
    // 18000 → +10 % = 19800, pas de last-minute inactif, plancher 12000.
    expect(detail.saisonCentimes).toBe(18_000);
    expect(detail.canalCentimes).toBe(19_800);
    expect(detail.lastMinuteCentimes).toBe(19_800);
    expect(detail.finalCentimes).toBe(19_800);
    expect(detail.etapes).toEqual([
      "saison Haute 18000 c",
      "canal 1000 bp",
    ]);
  });

  it("applique le plancher après la remise", () => {
    const detail = calculerPrixNuit({
      date: "2027-07-10",
      baseCentimes: 10_000,
      logementId: "l1",
      saisons: [],
      regleLastMinute: {
        id: "r1",
        logementId: "l1",
        joursAvant: 30,
        remiseBp: 9_000,
        actif: true,
      },
      aujourdHui: "2027-07-01",
      plancherCentimes: 5_000,
    });
    expect(detail.lastMinuteCentimes).toBe(1_000);
    expect(detail.finalCentimes).toBe(5_000);
    expect(detail.etapes).toContain("plancher 5000 c");
  });

  it("refuse une date ou un prix de base invalide", () => {
    expect(() =>
      calculerPrixNuit({
        date: "2027-13-01",
        baseCentimes: 10_000,
        logementId: "l1",
        saisons: [],
        aujourdHui: "2027-07-01",
      }),
    ).toThrow("Date invalide");
    expect(() =>
      calculerPrixNuit({
        date: "2027-07-10",
        baseCentimes: -1,
        logementId: "l1",
        saisons: [],
        aujourdHui: "2027-07-01",
      }),
    ).toThrow("prix de base");
  });

  it("applique la gap night avant le plancher", () => {
    const detail = calculerPrixNuit({
      date: "2027-07-10",
      baseCentimes: 10_000,
      logementId: "l1",
      saisons: [],
      regleGap: {
        id: "g1",
        logementId: "l1",
        nuitsMax: 1,
        remiseBp: 2_000,
        actif: true,
      },
      aujourdHui: "2027-07-01",
      plancherCentimes: 8_500,
    });
    expect(detail.lastMinuteCentimes).toBe(10_000);
    expect(detail.gapCentimes).toBe(8_000);
    expect(detail.finalCentimes).toBe(8_500);
    expect(detail.etapes).toContain("gap night -2000 bp");
    expect(detail.etapes).toContain("plancher 8500 c");
  });
});

describe("remise long séjour", () => {
  const regle = {
    id: "r1",
    logementId: "l1",
    nuitsMin: 7,
    remiseBp: 1_000,
    actif: true,
  };

  it("s'applique au palier atteint", () => {
    expect(appliquerRemiseSejour(10_000, 6, regle)).toBe(10_000);
    expect(appliquerRemiseSejour(10_000, 7, regle)).toBe(9_000);
  });

  it("ignore une règle inactive", () => {
    expect(
      appliquerRemiseSejour(10_000, 10, { ...regle, actif: false }),
    ).toBe(10_000);
  });

  it("borne la remise gap", () => {
    expect(
      appliquerGapNight(10_000, {
        id: "g1",
        logementId: null,
        nuitsMax: 2,
        remiseBp: 5_000,
        actif: true,
      }),
    ).toBe(5_000);
  });
});

describe("tarification — entrées invalides", () => {
  it("tranche deux saisons par priorité, spécificité puis début", () => {
    const ancienne = saison({ id: "ancienne", debut: "2027-06-01" });
    const recente = saison({ id: "recente", debut: "2027-07-15" });
    expect(
      saisonApplicable([ancienne, recente], "2027-08-01", "l1")?.id,
    ).toBe("recente");
  });

  it("ignore un ajustement canal non entier", () => {
    expect(
      appliquerPrixCanal(10_000, { mode: "regle", valeur: 1.5 }),
    ).toBe(10_000);
  });

  it("ignore une règle last-minute hors bornes", () => {
    expect(
      appliquerLastMinute(10_000, "2027-07-10", "2027-07-01", {
        id: "lm",
        logementId: null,
        joursAvant: 100,
        remiseBp: 1_000,
        actif: true,
      }),
    ).toBe(10_000);
  });

  it("ignore une règle de gap hors bornes", () => {
    expect(
      appliquerGapNight(10_000, {
        id: "gap",
        logementId: null,
        nuitsMax: 0,
        remiseBp: 1_000,
        actif: true,
      }),
    ).toBe(10_000);
  });

  it("refuse une date ou un aujourd'hui mal formés", () => {
    expect(() =>
      calculerPrixNuit({
        date: "2027-7-1",
        baseCentimes: 10_000,
        logementId: "l1",
        saisons: [],
        aujourdHui: "2027-07-01",
      }),
    ).toThrow("Date invalide");
    expect(() =>
      calculerPrixNuit({
        date: "2027-07-01",
        baseCentimes: 10_000,
        logementId: "l1",
        saisons: [],
        aujourdHui: "pas-une-date",
      }),
    ).toThrow("Date du jour invalide");
  });
});

describe("tarification — tri et canal fixe", () => {
  it("préfère la saison du logement à priorité égale", () => {
    const locale = saison({ id: "locale" });
    const globale = saison({ id: "globale", logementId: null });
    const autre = saison({ id: "locale-2" });
    expect(
      saisonApplicable([locale, globale, autre], "2027-08-01", "l1")?.id,
    ).toBe("locale");
  });

  it("explique un prix de canal fixe", () => {
    const detail = calculerPrixNuit({
      date: "2027-08-01",
      baseCentimes: 10_000,
      logementId: "l1",
      saisons: [],
      regleCanal: { mode: "fixe", valeur: 9_000 },
      aujourdHui: "2027-07-01",
    });
    expect(detail.etapes).toContain("canal fixe 9000 c");
  });
});
