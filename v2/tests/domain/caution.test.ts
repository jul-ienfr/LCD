import { describe, expect, it } from "vitest";
import {
  TRANSITIONS_CAUTION,
  montantCautionValide,
  montantRetenuValide,
  planifierRepriseCaution,
} from "@/domain/caution";

describe("caution", () => {
  it("valide les montants", () => {
    expect(montantCautionValide(50_000)).toBe(true);
    expect(montantCautionValide(0)).toBe(false);
    expect(montantCautionValide(-1)).toBe(false);
    expect(montantCautionValide(10_000_001)).toBe(false);
    expect(montantRetenuValide(10_000, 50_000)).toBe(true);
    expect(montantRetenuValide(50_000, 50_000)).toBe(true);
    expect(montantRetenuValide(50_001, 50_000)).toBe(false);
    expect(montantRetenuValide(0, 50_000)).toBe(false);
  });

  it("contrôle les transitions", () => {
    expect(TRANSITIONS_CAUTION.attendue).toEqual(["recue"]);
    expect(TRANSITIONS_CAUTION.recue).toEqual(["restituee", "retenue"]);
    expect(TRANSITIONS_CAUTION.restituee).toEqual([]);
    expect(TRANSITIONS_CAUTION.retenue).toEqual([]);
  });

  it("ne planifie rien quand l'autorisation couvre le départ", () => {
    const plan = planifierRepriseCaution({
      fin: "2027-01-10",
      expireLe: new Date("2027-01-20T00:00:00Z"),
      aujourdHui: "2027-01-02",
    });
    expect(plan.requise).toBe(false);
    expect(plan.expireAvantDepart).toBe(false);
    expect(plan.dateProchaine).toBeNull();
  });

  it("planifie la reprise à J-30 puis la signale requise", () => {
    const fin = "2027-02-10";
    const expireLe = new Date("2027-01-15T00:00:00Z");

    const avant = planifierRepriseCaution({
      fin,
      expireLe,
      aujourdHui: "2027-01-01",
    });
    expect(avant.requise).toBe(false);
    expect(avant.dateProchaine).toBe("2027-01-11");
    expect(avant.expireAvantDepart).toBe(true);

    const j30 = planifierRepriseCaution({
      fin,
      expireLe,
      aujourdHui: "2027-01-12",
    });
    expect(j30).toMatchObject({
      requise: true,
      echeance: "j30",
      dateProchaine: "2027-01-12",
    });

    const j7 = planifierRepriseCaution({
      fin,
      expireLe,
      aujourdHui: "2027-02-04",
    });
    expect(j7).toMatchObject({ requise: true, echeance: "j7" });
  });
});

describe("reprise sans empreinte", () => {
  it("ne planifie rien sans date d'expiration", () => {
    expect(
      planifierRepriseCaution({
        fin: "2027-02-10",
        expireLe: null,
        aujourdHui: "2027-01-01",
      }),
    ).toMatchObject({ requise: false, dateProchaine: null });
  });
});
