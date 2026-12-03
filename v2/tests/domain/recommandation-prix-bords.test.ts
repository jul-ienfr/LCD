import { describe, expect, it } from "vitest";
import {
  BORNES_PRIX_DEFAUT,
  bornerPrix,
  joursInclus,
  prixEffectif,
  recommandationARetenir,
  validerRecommandation,
  type RecommandationPrix,
} from "@/domain/recommandation-prix";

/**
 * Recommandations de prix — refus et cas limites (couverture 100 %, FR-030).
 */

function recommandation(
  partiel: Partial<RecommandationPrix> = {},
): RecommandationPrix {
  return {
    logementId: "logement-1",
    jour: "2026-12-24",
    prixActuelCentimes: 12_000,
    prixRecommandeCentimes: 15_000,
    source: "partenaire",
    confiance: 70,
    facteurs: [{ code: "weekend", libelle: "Week-end", impactPourcent: 12 }],
    statut: "proposee",
    importeeLe: "2026-11-09T06:00:00.000Z",
    ...partiel,
  };
}

describe("validerRecommandation — refus", () => {
  it("refuse un logement manquant et un jour invalide", () => {
    expect(() => validerRecommandation(recommandation({ logementId: " " }))).toThrow(
      "Logement manquant",
    );
    expect(() => validerRecommandation(recommandation({ jour: "24/12/2026" }))).toThrow(
      "Jour invalide",
    );
  });

  it("refuse un prix recommandé non entier et un prix actuel invalide", () => {
    expect(() =>
      validerRecommandation(recommandation({ prixRecommandeCentimes: 1.5 })),
    ).toThrow("Prix recommandé invalide");
    expect(() =>
      validerRecommandation(recommandation({ prixActuelCentimes: 1.5 })),
    ).toThrow("Prix actuel invalide");
  });

  it("refuse une confiance hors 0-100", () => {
    expect(() => validerRecommandation(recommandation({ confiance: -1 }))).toThrow(
      "Confiance attendue",
    );
    expect(() => validerRecommandation(recommandation({ confiance: 101 }))).toThrow(
      "Confiance attendue",
    );
  });

  it("refuse un facteur incomplet ou hors limites", () => {
    expect(() =>
      validerRecommandation(
        recommandation({ facteurs: [{ code: " ", libelle: "X", impactPourcent: 1 }] }),
      ),
    ).toThrow("Facteur de prix incomplet");
    expect(() =>
      validerRecommandation(
        recommandation({
          facteurs: [{ code: "x", libelle: "X", impactPourcent: 500 }],
        }),
      ),
    ).toThrow("Impact de facteur hors limites");
  });

  it("refuse une date d'import invalide", () => {
    expect(() =>
      validerRecommandation(recommandation({ importeeLe: "pas-une-date" })),
    ).toThrow("Date d'import invalide");
  });

  it("valide une recommandation conforme avec un prix actuel nul", () => {
    expect(() =>
      validerRecommandation(recommandation({ prixActuelCentimes: null })),
    ).not.toThrow();
  });
});

describe("prixEffectif et joursInclus", () => {
  it("refuse un prix catalogue invalide", () => {
    expect(() =>
      prixEffectif({ prixCatalogueCentimes: -1 }),
    ).toThrow("Prix catalogue invalide");
  });

  it("applique la priorité override puis recommandation puis catalogue", () => {
    expect(
      prixEffectif({
        prixCatalogueCentimes: 12_000,
        overrideManuelCentimes: 20_000,
      }).origine,
    ).toBe("override");
    expect(
      prixEffectif({
        prixCatalogueCentimes: 12_000,
        recommandationAppliqueeCentimes: 18_000,
      }).origine,
    ).toBe("recommandation");
    expect(prixEffectif({ prixCatalogueCentimes: 12_000 }).origine).toBe(
      "catalogue",
    );
  });

  it("borne un override hors cadre", () => {
    const resultat = prixEffectif({
      prixCatalogueCentimes: 12_000,
      overrideManuelCentimes: 9_000_000,
      bornes: BORNES_PRIX_DEFAUT,
    });
    expect(resultat.prixCentimes).toBe(bornerPrix(9_000_000, BORNES_PRIX_DEFAUT));
  });

  it("rend une plage incluse et une plage invalide vide", () => {
    expect(joursInclus("2027-01-01", "2027-01-03")).toEqual([
      "2027-01-01",
      "2027-01-02",
      "2027-01-03",
    ]);
    expect(joursInclus("pas-une-date", "2027-01-03")).toEqual([]);
  });

  it("borne une plage très longue à 370 jours", () => {
    expect(joursInclus("2020-01-01", "2030-01-01")).toHaveLength(371);
  });
});

describe("recommandationARetenir", () => {
  it("rend null sans candidat assez confiant", () => {
    expect(recommandationARetenir([])).toBeNull();
    expect(recommandationARetenir([recommandation({ confiance: 10 })])).toBeNull();
  });

  it("retenu la plus confiante puis la plus récente", () => {
    const confiante = recommandation({ confiance: 90 });
    const recente = recommandation({
      confiance: 90,
      importeeLe: "2026-12-01T00:00:00.000Z",
    });
    expect(recommandationARetenir([confiante, recente])).toBe(recente);
  });
});