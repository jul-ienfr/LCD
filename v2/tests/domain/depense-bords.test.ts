import { describe, expect, it } from "vitest";
import { ErreurMetier } from "@/domain/erreurs";
import {
  depensesPourLogement,
  depensesPourProprietaire,
  IMPUTATIONS_DEPENSE,
  imputationDepenseValide,
  repartirDepensesProprietaire,
  validerDepense,
  type DepenseImputable,
  type DepenseInput,
} from "@/domain/depense";

const base: DepenseInput = {
  tenantId: "t1",
  logementId: "log-1",
  proprietaireId: "prop-1",
  imputation: "bien",
  categorie: "entretien",
  libelle: "Remplacement chauffe-eau",
  montantCentimes: 24_000,
  dateDepense: "2026-03-04",
};

describe("depense — bords de validation", () => {
  it("refuse une imputation inconnue", () => {
    expect(() =>
      validerDepense({ ...base, imputation: "inconnue" as never }),
    ).toThrow(/Imputation inconnue/);
    expect(imputationDepenseValide("bien")).toBe(true);
    expect(imputationDepenseValide("inconnue")).toBe(false);
    expect(IMPUTATIONS_DEPENSE).toContain("proprietaire");
  });

  it("refuse un montant au-delà de la plage", () => {
    expect(() =>
      validerDepense({ ...base, montantCentimes: 100_000_001 }),
    ).toThrow(/hors plage/);
  });

  it("exige un logement pour une dépense imputée au bien", () => {
    expect(() =>
      validerDepense({ ...base, logementId: null }),
    ).toThrow(/logement/i);
  });

  it("exige un propriétaire pour une dépense imputée au propriétaire", () => {
    expect(() =>
      validerDepense({
        ...base,
        imputation: "proprietaire",
        proprietaireId: null,
      }),
    ).toThrow(/propriétaire/i);
  });

  it("accepte une dépense espace sans logement ni propriétaire", () => {
    expect(() =>
      validerDepense({
        ...base,
        imputation: "espace",
        logementId: null,
        proprietaireId: null,
      }),
    ).not.toThrow();
  });
});

function imputable(partiel: Partial<DepenseImputable>): DepenseImputable {
  return {
    montantCentimes: 0,
    dateDepense: "2026-03-04",
    imputation: "bien",
    logementId: "log-1",
    proprietaireId: null,
    ...partiel,
  };
}

describe("répartition des dépenses — bords", () => {
  it("retourne 0 sans propriétaire", () => {
    expect(
      depensesPourProprietaire(
        [imputable({ imputation: "proprietaire", montantCentimes: 100 })],
        null,
        "2026-03-01",
        "2026-03-31",
      ),
    ).toBe(0);
  });

  it("retourne une carte vide sans logement", () => {
    const repartition = repartirDepensesProprietaire(
      [imputable({ imputation: "proprietaire", proprietaireId: "p1", montantCentimes: 100 })],
      [],
      "p1",
      "2026-03-01",
      "2026-03-31",
    );
    expect(repartition.size).toBe(0);
  });

  it("répartit au centime près et déduplique les logements", () => {
    const repartition = repartirDepensesProprietaire(
      [
        imputable({ imputation: "proprietaire", proprietaireId: "p1", montantCentimes: 100 }),
      ],
      ["log-1", "log-2", "log-1"],
      "p1",
      "2026-03-01",
      "2026-03-31",
    );
    expect([...repartition.entries()]).toEqual([
      ["log-1", 50],
      ["log-2", 50],
    ]);
  });

  it("ignore les dépenses hors période pour un logement", () => {
    expect(
      depensesPourLogement(
        [
          imputable({ montantCentimes: 100, dateDepense: "2026-02-28" }),
          imputable({ montantCentimes: 200, dateDepense: "2026-03-15" }),
        ],
        "log-1",
        "2026-03-01",
        "2026-03-31",
      ),
    ).toBe(200);
  });
});
