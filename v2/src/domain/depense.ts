/**
 * FR-048 — Dépenses imputables (bien, propriétaire ou espace).
 *
 * Domaine pur : aucune dépendance SvelteKit, Drizzle ou externe. Une dépense
 * porte une catégorie, un montant en centimes, une date, une imputation et,
 * facultativement, un justificatif (clé de stockage + nom + type).
 *
 * Une dépense imputée à un bien s'ajoute aux charges du relevé propriétaire
 * du logement ; une dépense imputée à un propriétaire s'ajoute à ses charges
 * quel que soit le logement.
 */

import { ErreurMetier } from "./erreurs";

export const CATEGORIES_DEPENSE = [
  "entretien",
  "menage",
  "fournitures",
  "energie",
  "assurance",
  "taxe",
  "travaux",
  "commission",
  "autre",
] as const;

export type CategorieDepense = (typeof CATEGORIES_DEPENSE)[number];

export const IMPUTATIONS_DEPENSE = ["bien", "proprietaire", "espace"] as const;

export type ImputationDepense = (typeof IMPUTATIONS_DEPENSE)[number];

export const LIBELLES_CATEGORIE_DEPENSE: Record<CategorieDepense, string> = {
  entretien: "Entretien",
  menage: "Ménage",
  fournitures: "Fournitures",
  energie: "Énergie",
  assurance: "Assurance",
  taxe: "Taxe",
  travaux: "Travaux",
  commission: "Commission",
  autre: "Autre",
};

export interface JustificatifDepense {
  cle: string;
  nom: string;
  type: string;
  taille: number;
}

export interface Depense {
  id: string;
  tenantId: string;
  logementId: string | null;
  proprietaireId: string | null;
  imputation: ImputationDepense;
  categorie: CategorieDepense;
  libelle: string;
  montantCentimes: number;
  dateDepense: string;
  justificatif: JustificatifDepense | null;
  note: string | null;
  creePar: string | null;
}

export interface DepenseInput {
  tenantId: string;
  logementId: string | null;
  proprietaireId: string | null;
  imputation: ImputationDepense;
  categorie: CategorieDepense;
  libelle: string;
  montantCentimes: number;
  dateDepense: string;
  justificatif?: JustificatifDepense | null;
  note?: string | null;
  creePar?: string | null;
}

export function categorieDepenseValide(
  categorie: string,
): categorie is CategorieDepense {
  return (CATEGORIES_DEPENSE as readonly string[]).includes(categorie);
}

export function imputationDepenseValide(
  imputation: string,
): imputation is ImputationDepense {
  return (IMPUTATIONS_DEPENSE as readonly string[]).includes(imputation);
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** Valide une saisie et renvoie une erreur métier explicite sinon. */
export function validerDepense(input: DepenseInput): void {
  if (!input.libelle.trim()) {
    throw new ErreurMetier("DEPENSE_INVALIDE", "Le libellé est obligatoire.");
  }
  if (!categorieDepenseValide(input.categorie)) {
    throw new ErreurMetier("DEPENSE_INVALIDE", "Catégorie inconnue.");
  }
  if (!imputationDepenseValide(input.imputation)) {
    throw new ErreurMetier("DEPENSE_INVALIDE", "Imputation inconnue.");
  }
  if (!Number.isInteger(input.montantCentimes) || input.montantCentimes <= 0) {
    throw new ErreurMetier(
      "DEPENSE_INVALIDE",
      "Le montant doit être un entier positif en centimes.",
    );
  }
  if (input.montantCentimes > 100_000_000) {
    throw new ErreurMetier("DEPENSE_INVALIDE", "Montant hors plage.");
  }
  if (!DATE_RE.test(input.dateDepense)) {
    throw new ErreurMetier("DEPENSE_INVALIDE", "Date attendue en AAAA-MM-JJ.");
  }
  if (input.imputation === "bien" && !input.logementId) {
    throw new ErreurMetier(
      "DEPENSE_INVALIDE",
      "Une dépense imputée au bien exige un logement.",
    );
  }
  if (input.imputation === "proprietaire" && !input.proprietaireId) {
    throw new ErreurMetier(
      "DEPENSE_INVALIDE",
      "Une dépense imputée au propriétaire exige un propriétaire.",
    );
  }
}

/** Somme des dépenses, en centimes. */
export function totalDepenses(
  depenses: readonly { montantCentimes: number }[],
): number {
  return depenses.reduce((total, d) => total + d.montantCentimes, 0);
}

/** Vue minimale d'une dépense, suffisante pour l'imputation aux charges. */
export interface DepenseImputable {
  montantCentimes: number;
  dateDepense: string;
  imputation: ImputationDepense;
  logementId: string | null;
  proprietaireId: string | null;
}

/**
 * Montant des dépenses qui doivent entrer dans les charges d'un logement :
 * imputées au bien lui-même ou à son propriétaire, sur la période couverte.
 */
export function depensesPourLogement(
  depenses: readonly DepenseImputable[],
  logementId: string,
  proprietaireId: string | null,
  du: string,
  au: string,
): number {
  return depenses
    .filter((d) => d.dateDepense >= du && d.dateDepense <= au)
    .filter(
      (d) =>
        (d.imputation === "bien" && d.logementId === logementId) ||
        (d.imputation === "proprietaire" &&
          proprietaireId !== null &&
          d.proprietaireId === proprietaireId),
    )
    .reduce((total, d) => total + d.montantCentimes, 0);
}
