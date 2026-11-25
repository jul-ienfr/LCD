/**
 * FR-052 — Export FEC (fichier des écritures comptables).
 *
 * Format normalisé attendu par l'administration fiscale (art. A47 A-1 du
 * LPF) : fichier texte tabulé/pipe, en-tête à 18 colonnes, dates AAAAMMJJ,
 * montants à deux décimales séparées par une virgule, sans séparateur de
 * milliers.
 *
 * Le contenu vient du journal comptable en partie double déjà produit par
 * `export-comptable.ts` : une écriture = un journal + une date + une pièce.
 * Aucune dépendance SvelteKit, Drizzle ou externe.
 */

import type { LigneJournalComptable } from "./export-comptable";

/** En-tête figé du FEC (18 colonnes, ordre officiel). */
export const COLONNES_FEC = [
  "JournalCode",
  "JournalLib",
  "EcritureNum",
  "EcritureDate",
  "CompteNum",
  "CompteLib",
  "CompAuxNum",
  "CompAuxLib",
  "PieceRef",
  "PieceDate",
  "EcritureLib",
  "Debit",
  "Credit",
  "EcritureLet",
  "DateLet",
  "ValidDate",
  "Montantdevise",
  "Idevise",
] as const;

export const DEVISE_FEC = "EUR";

/** Libellés des journaux et des comptes utilisés par le plan simplifié. */
export const LIBELLES_JOURNAUX: Record<string, string> = {
  VTES: "Journal des ventes",
  TRES: "Journal de trésorerie",
};

export const LIBELLES_COMPTES: Record<string, string> = {
  "411000": "Clients",
  "445710": "TVA collectée",
  "447000": "Taxe de séjour",
  "512000": "Banque",
  "530000": "Caisse",
  "706000": "Prestations de services",
};

export function libelleJournal(code: string): string {
  return LIBELLES_JOURNAUX[code] ?? code;
}

export function libelleCompte(numero: string): string {
  return LIBELLES_COMPTES[numero] ?? numero;
}

/** Date ISO (AAAA-MM-JJ) vers le format FEC (AAAAMMJJ). */
export function dateFec(dateIso: string): string {
  return dateIso.replaceAll("-", "").slice(0, 8);
}

/** Montant entier en centimes vers un décimal FEC à deux chiffres. */
export function montantFec(centimes: number): string {
  const valeur = Math.abs(Math.round(centimes));
  const euros = Math.trunc(valeur / 100);
  const cents = valeur % 100;
  return `${euros},${String(cents).padStart(2, "0")}`;
}

/**
 * Construit les lignes FEC du journal comptable.
 *
 * Les lignes sont groupées par (journal, date, pièce) : chaque groupe reçoit
 * un numéro d'écriture séquentiel et stable (ordre du journal fourni).
 * `CompAuxNum`/`CompAuxLib` restent vides : le plan simplifié ne tient pas de
 * comptabilité auxiliaire par client.
 */
export function versLignesFec(
  journal: readonly LigneJournalComptable[],
): string[][] {
  const numeros = new Map<string, string>();
  const lignes: string[][] = [];

  for (const ligne of journal) {
    const cle = `${ligne.journal}|${ligne.date}|${ligne.piece}`;
    let numero = numeros.get(cle);
    if (!numero) {
      numero = `${ligne.journal}${String(numeros.size + 1).padStart(6, "0")}`;
      numeros.set(cle, numero);
    }
    lignes.push([
      ligne.journal,
      libelleJournal(ligne.journal),
      numero,
      dateFec(ligne.date),
      ligne.compte,
      libelleCompte(ligne.compte),
      "",
      "",
      ligne.piece,
      dateFec(ligne.date),
      ligne.libelle,
      montantFec(ligne.debitCentimes),
      montantFec(ligne.creditCentimes),
      "",
      "",
      "",
      montantFec(ligne.debitCentimes + ligne.creditCentimes),
      DEVISE_FEC,
    ]);
  }

  return lignes;
}

/**
 * Sérialise un FEC complet : en-tête puis lignes, séparateur pipe, fin de
 * ligne CRLF, encodage UTF-8 (BOM ajouté par l'export HTTP).
 */
export function serialiserFec(lignes: readonly string[][]): string {
  return [COLONNES_FEC.join("|"), ...lignes.map((l) => l.join("|"))].join(
    "\r\n",
  );
}
