import { describe, expect, it } from "vitest";
import { ImporterReleveBancaire } from "@/application/use-cases/importer-releve-bancaire";

/**
 * Import d'un relevé bancaire — refus d'entrée (couverture 100 %, FR-030).
 * Complète `importer-releve-bancaire.test.ts` : nom de fichier, CSV invalide,
 * relevé sans opération lisible.
 */

function importerVide() {
  return {
    async enregistrer() {
      return { id: "import-1" };
    },
  } as never;
}

const paiements = { async listerParMois() { return []; } } as never;

describe("ImporterReleveBancaire — entrées refusées", () => {
  const base = {
    tenantId: "t1",
    ref: "IMP-1",
    nomFichier: "releve.csv",
  };

  it("refuse un nom de fichier vide", async () => {
    const importer = new ImporterReleveBancaire(importerVide(), paiements);
    await expect(
      importer.executer({ ...base, nomFichier: "   ", texte: "date;libelle;montant\n2027-01-01;X;1,00" }),
    ).rejects.toThrow("Nom de fichier manquant");
  });

  it("refuse un CSV dont la première erreur est reportée", async () => {
    const importer = new ImporterReleveBancaire(importerVide(), paiements);
    await expect(
      importer.executer({ ...base, texte: "date;libelle\n2027-01-01;X" }),
    ).rejects.toThrow("En-tête attendu");
  });

  it("refuse un relevé sans opération lisible", async () => {
    const importer = new ImporterReleveBancaire(importerVide(), paiements);
    await expect(
      importer.executer({ ...base, texte: "date;libelle;montant" }),
    ).rejects.toThrow("CSV vide");
  });

  it("transmet le relevé lu au dépôt des imports", async () => {
    let enregistre: unknown = null;
    const importer = new ImporterReleveBancaire(
      {
        async enregistrer(donnees: unknown) {
          enregistre = donnees;
          return { id: "import-1" };
        },
      } as never,
      paiements,
    );
    const resultat = await importer.executer({
      ...base,
      texte: "date;libelle;montant\n2027-01-01;VIR;10,00",
    });
    expect(resultat).toEqual({ id: "import-1" });
    expect(enregistre).toMatchObject({
      tenantId: "t1",
      ref: "IMP-1",
      nomFichier: "releve.csv",
    });
  });
});