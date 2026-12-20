import type { Centimes } from "./pricing";
import type {
  FormatElectronique,
  StatutElectronique,
} from "./facturation-electronique";

export type FactureId = string;
export type StatutFacture = "brouillon" | "emise" | "payee" | "annulee";

export const TRANSITIONS_FACTURE: Record<StatutFacture, StatutFacture[]> = {
  brouillon: ["emise", "annulee"],
  emise: ["payee", "annulee"],
  payee: [],
  annulee: [],
};

export interface FactureLigne {
  id?: string;
  designation: string;
  quantite: number;
  prixUnitaireCentimes: Centimes;
  totalCentimes: Centimes;
}

export interface Facture {
  id: FactureId;
  tenantId: string;
  logementId: string;
  reservationId: string | null;
  numero: string;
  clientNom: string;
  clientEmail: string | null;
  /** Langue du destinataire pour l'e-mail ; absent = français. */
  langue?: string;
  dateEmission: string; // AAAA-MM-JJ
  echeance: string | null;
  montantHtCentimes: Centimes;
  tvaCentimes: Centimes;
  taxeSejourCentimes: Centimes;
  montantTtcCentimes: Centimes;
  statut: StatutFacture;
  notes: string | null;
  /** Spec 011 (FR-013) : cycle et fichier de facturation électronique. */
  statutElectronique?: StatutElectronique;
  formatElectronique?: FormatElectronique | null;
  fichierElectronique?: string | null;
  electroniqueTentatives?: number;
  electroniqueDerniereErreur?: string | null;
  electroniqueEmiseLe?: Date | null;
  lignes: FactureLigne[];
  createdAt: Date;
  updatedAt: Date;
}

export function numeroFactureValide(numero: string): boolean {
  return /^[A-Z0-9][A-Z0-9-]{2,31}$/.test(numero);
}

/** Prochain numéro séquentiel au format PREFIXE-AAAA-0001. */
export function prochainNumeroFacture(
  numeros: string[],
  annee: number,
  prefixe = "FAC",
): string {
  const debut = `${prefixe}-${annee}-`;
  const valeurs = numeros
    .filter((numero) => numero.startsWith(debut))
    .map((numero) => Number(numero.slice(debut.length)))
    .filter((valeur) => Number.isInteger(valeur) && valeur > 0);
  const suivant = (valeurs.length > 0 ? Math.max(...valeurs) : 0) + 1;
  return `${debut}${String(suivant).padStart(4, "0")}`;
}


export function totalLigne(
  quantite: number,
  prixUnitaireCentimes: Centimes,
): Centimes {
  if (!Number.isInteger(quantite) || quantite <= 0) {
    throw new Error("La quantité doit être un entier strictement positif.");
  }
  if (!Number.isInteger(prixUnitaireCentimes) || prixUnitaireCentimes < 0) {
    throw new Error("Le prix unitaire doit être un entier positif.");
  }
  return quantite * prixUnitaireCentimes;
}

export function totauxFacture(
  lignes: Pick<FactureLigne, "totalCentimes">[],
  tvaCentimes: Centimes,
  taxeSejourCentimes: Centimes,
): { htCentimes: Centimes; ttcCentimes: Centimes } {
  for (const ligne of lignes) {
    if (!Number.isInteger(ligne.totalCentimes) || ligne.totalCentimes < 0) {
      throw new Error("Total de ligne invalide.");
    }
  }
  if (!Number.isInteger(tvaCentimes) || tvaCentimes < 0) {
    throw new Error("TVA invalide.");
  }
  if (!Number.isInteger(taxeSejourCentimes) || taxeSejourCentimes < 0) {
    throw new Error("Taxe de séjour invalide.");
  }

  const htCentimes = lignes.reduce((total, l) => total + l.totalCentimes, 0);
  return {
    htCentimes,
    ttcCentimes: htCentimes + tvaCentimes + taxeSejourCentimes,
  };
}
