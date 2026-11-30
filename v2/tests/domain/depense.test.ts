import { describe, expect, it } from "vitest";
import { ErreurMetier } from "@/domain/erreurs";
import {
  CATEGORIES_DEPENSE,
  depensesPourLogement,
  depensesPourProprietaire,
  repartirDepensesProprietaire,
  totalDepenses,
  validerDepense,
  type Depense,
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

function depense(partiel: Partial<Depense>): Depense {
  return {
    id: "d",
    tenantId: "t1",
    logementId: null,
    proprietaireId: null,
    imputation: "bien",
    categorie: "entretien",
    libelle: "x",
    montantCentimes: 1000,
    dateDepense: "2026-03-04",
    justificatif: null,
    note: null,
    creePar: null,
    ...partiel,
  };
}

describe("validerDepense", () => {
  it("accepte une saisie complète", () => {
    expect(() => validerDepense(base)).not.toThrow();
  });

  it("refuse un libellé vide", () => {
    expect(() => validerDepense({ ...base, libelle: "  " })).toThrow(
      ErreurMetier,
    );
  });

  it("refuse une catégorie inconnue", () => {
    expect(() =>
      validerDepense({ ...base, categorie: "inconnue" as never }),
    ).toThrow(ErreurMetier);
  });

  it("refuse un montant nul, négatif ou non entier", () => {
    expect(() => validerDepense({ ...base, montantCentimes: 0 })).toThrow(
      ErreurMetier,
    );
    expect(() => validerDepense({ ...base, montantCentimes: -10 })).toThrow(
      ErreurMetier,
    );
    expect(() => validerDepense({ ...base, montantCentimes: 10.5 })).toThrow(
      ErreurMetier,
    );
  });

  it("refuse une date hors format", () => {
    expect(() => validerDepense({ ...base, dateDepense: "04/03/2026" })).toThrow(
      ErreurMetier,
    );
  });

  it("exige un logement pour une imputation bien", () => {
    expect(() => validerDepense({ ...base, logementId: null })).toThrow(
      ErreurMetier,
    );
  });

  it("exige un propriétaire pour une imputation propriétaire", () => {
    expect(() =>
      validerDepense({
        ...base,
        imputation: "proprietaire",
        proprietaireId: null,
        logementId: null,
      }),
    ).toThrow(ErreurMetier);
  });

  it("expose neuf catégories", () => {
    expect(CATEGORIES_DEPENSE).toHaveLength(9);
  });
});

describe("totaux et imputation", () => {
  it("somme les montants", () => {
    expect(
      totalDepenses([{ montantCentimes: 1200 }, { montantCentimes: 800 }]),
    ).toBe(2000);
  });

  it("ne compte que les dépenses imputées au bien demandé", () => {
    const depenses: Depense[] = [
      depense({ montantCentimes: 1000, logementId: "log-1" }),
      depense({ montantCentimes: 2000, logementId: "log-2" }),
      depense({
        montantCentimes: 3000,
        imputation: "proprietaire",
        proprietaireId: "prop-1",
      }),
      depense({
        montantCentimes: 4000,
        imputation: "proprietaire",
        proprietaireId: "prop-2",
      }),
      depense({ montantCentimes: 5000, imputation: "espace" }),
    ];
    expect(
      depensesPourLogement(
        depenses,
        "log-1",
        "2026-03-01",
        "2026-03-31",
      ),
    ).toBe(1000);
    expect(
      depensesPourProprietaire(
        depenses,
        "prop-1",
        "2026-03-01",
        "2026-03-31",
      ),
    ).toBe(3000);
  });

  it("répartit une charge propriétaire une seule fois et au centime près", () => {
    const depenses: Depense[] = [
      depense({
        montantCentimes: 3001,
        imputation: "proprietaire",
        proprietaireId: "prop-1",
      }),
      depense({
        montantCentimes: 9000,
        imputation: "proprietaire",
        proprietaireId: "prop-1",
        dateDepense: "2026-04-01",
      }),
    ];
    const parts = repartirDepensesProprietaire(
      depenses,
      ["log-1", "log-2", "log-1"],
      "prop-1",
      "2026-03-01",
      "2026-03-31",
    );

    expect(parts.get("log-1")).toBe(1501);
    expect(parts.get("log-2")).toBe(1500);
    expect([...parts.values()].reduce((total, montant) => total + montant, 0)).toBe(
      3001,
    );
  });

  it("ignore les dépenses hors période", () => {
    const depenses: Depense[] = [
      depense({
        montantCentimes: 1000,
        logementId: "log-1",
        dateDepense: "2026-02-28",
      }),
      depense({
        montantCentimes: 2000,
        logementId: "log-1",
        dateDepense: "2026-03-15",
      }),
      depense({
        montantCentimes: 4000,
        logementId: "log-1",
        dateDepense: "2026-04-01",
      }),
    ];
    expect(
      depensesPourLogement(
        depenses,
        "log-1",
        "2026-03-01",
        "2026-03-31",
      ),
    ).toBe(2000);
  });
});
