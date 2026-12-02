import { describe, expect, it } from "vitest";
import {
  ajustementPlanValide,
  codePlanValide,
  fusionnerRestrictionsPlan,
  modePlanValide,
  nomPlanValide,
  prioritePlanValide,
  prixPlanDerive,
} from "@/domain/plan-tarifaire";
import type { RestrictionSejour } from "@/domain/restriction-sejour";

/**
 * Plans tarifaires — validateurs et fusions (couverture 100 %, FR-030).
 * Complète `plan-tarifaire.test.ts`.
 */

function restriction(
  date: string,
  surcharge: Partial<RestrictionSejour> = {},
): RestrictionSejour {
  return {
    id: `r-${date}`,
    tenantId: "t1",
    logementId: "l1",
    date,
    sejourMin: null,
    sejourMax: null,
    arriveeAutorisee: null,
    departAutorisee: null,
    stopSell: null,
    updatedAt: new Date(),
    ...surcharge,
  };
}

describe("validateurs de plan tarifaire", () => {
  it("accepte et refuse les codes de plan", () => {
    expect(codePlanValide("non-remboursable")).toBe(true);
    expect(codePlanValide("a")).toBe(true);
    expect(codePlanValide("-a")).toBe(false);
    expect(codePlanValide("a-")).toBe(false);
    expect(codePlanValide("A")).toBe(false);
    expect(codePlanValide("")).toBe(false);
    expect(codePlanValide("a".repeat(33))).toBe(false);
  });

  it("accepte et refuse les noms de plan", () => {
    expect(nomPlanValide("Plan")).toBe(true);
    expect(nomPlanValide("  A  ")).toBe(false);
    expect(nomPlanValide("x".repeat(81))).toBe(false);
  });

  it("accepte et refuse les priorités", () => {
    expect(prioritePlanValide(0)).toBe(true);
    expect(prioritePlanValide(1_000)).toBe(true);
    expect(prioritePlanValide(-1)).toBe(false);
    expect(prioritePlanValide(1_001)).toBe(false);
    expect(prioritePlanValide(1.5)).toBe(false);
  });

  it("reconnaît les modes de plan", () => {
    expect(modePlanValide("independant")).toBe(true);
    expect(modePlanValide("derive")).toBe(true);
    expect(modePlanValide("autre")).toBe(false);
  });

  it("accepte et refuse les ajustements", () => {
    expect(ajustementPlanValide(-90)).toBe(true);
    expect(ajustementPlanValide(500)).toBe(true);
    expect(ajustementPlanValide(-91)).toBe(false);
    expect(ajustementPlanValide(501)).toBe(false);
    expect(ajustementPlanValide(1.5)).toBe(false);
  });

  it("ne descend jamais sous un centime pour un prix dérivé", () => {
    expect(prixPlanDerive(1000, -100)).toBe(1);
    expect(prixPlanDerive(10_000, 10)).toBe(11_000);
  });
});

describe("fusion des restrictions d'un plan", () => {
  it("rend les restrictions du plan triées quand le plan n'hérite pas", () => {
    const fusion = fusionnerRestrictionsPlan(
      [restriction("2027-01-01", { sejourMin: 2 })],
      [restriction("2027-01-03", { sejourMax: 5 }), restriction("2027-01-02", { stopSell: true })],
      false,
    );
    expect(fusion.map((r) => r.date)).toEqual(["2027-01-02", "2027-01-03"]);
    expect(fusion[0]?.sejourMin).toBeNull();
  });

  it("hérite des valeurs de base quand le plan ne les redéfinit pas", () => {
    const fusion = fusionnerRestrictionsPlan(
      [restriction("2027-01-01", { sejourMin: 2, stopSell: false })],
      [restriction("2027-01-01", { sejourMax: 7 })],
      true,
    );
    expect(fusion).toHaveLength(1);
    expect(fusion[0]).toMatchObject({
      sejourMin: 2,
      sejourMax: 7,
      stopSell: false,
    });
  });

  it("ajoute une restriction de plan absente de la base", () => {
    const fusion = fusionnerRestrictionsPlan(
      [restriction("2027-01-01", { sejourMin: 2 })],
      [restriction("2027-01-05", { sejourMax: 3 })],
      true,
    );
    expect(fusion.map((r) => r.date)).toEqual(["2027-01-01", "2027-01-05"]);
    expect(fusion[1]?.sejourMin).toBeNull();
  });
});