import { describe, expect, it } from "vitest";
import {
  COLONNES_FEC,
  dateFec,
  montantFec,
  serialiserFec,
  versLignesFec,
} from "@/domain/fec";
import type { LigneJournalComptable } from "@/domain/export-comptable";

const LIGNES: LigneJournalComptable[] = [
  {
    journal: "VTES",
    date: "2026-03-15",
    piece: "FAC-2026-0001",
    compte: "411000",
    libelle: "Jean Dupont",
    debitCentimes: 112_000,
    creditCentimes: 0,
  },
  {
    journal: "VTES",
    date: "2026-03-15",
    piece: "FAC-2026-0001",
    compte: "706000",
    libelle: "Jean Dupont",
    debitCentimes: 0,
    creditCentimes: 100_000,
  },
  {
    journal: "TRES",
    date: "2026-03-16",
    piece: "PAY-1",
    compte: "512000",
    libelle: "Virement",
    debitCentimes: 112_000,
    creditCentimes: 0,
  },
];

describe("export FEC", () => {
  it("formate les dates et montants au format fiscal", () => {
    expect(dateFec("2026-03-15")).toBe("20260315");
    expect(montantFec(112_000)).toBe("1120,00");
    expect(montantFec(5)).toBe("0,05");
    expect(montantFec(0)).toBe("0,00");
  });

  it("produit une écriture par journal, date et pièce", () => {
    const lignes = versLignesFec(LIGNES);
    expect(lignes).toHaveLength(3);
    expect(lignes[0]![2]).toBe("VTES000001");
    expect(lignes[1]![2]).toBe("VTES000001");
    expect(lignes[2]![2]).toBe("TRES000002");
    // Chaque ligne porte les 18 colonnes officielles.
    for (const ligne of lignes) expect(ligne).toHaveLength(COLONNES_FEC.length);
    expect(lignes[0]![3]).toBe("20260315");
    expect(lignes[0]![11]).toBe("1120,00");
    expect(lignes[0]![17]).toBe("EUR");
  });

  it("sérialise l'en-tête puis les lignes séparées par un pipe", () => {
    const texte = serialiserFec(versLignesFec(LIGNES));
    const [entete, ...reste] = texte.split("\r\n");
    expect(entete).toBe(COLONNES_FEC.join("|"));
    expect(reste).toHaveLength(3);
    expect(reste[0]!.split("|")).toHaveLength(18);
  });
});
