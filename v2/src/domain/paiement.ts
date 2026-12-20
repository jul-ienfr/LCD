// Paiements reçus sur une facture. Purement métier, sans framework.

import type { Centimes } from "./pricing";

export type ModePaiement =
  | "virement"
  | "especes"
  | "cheque"
  | "cb"
  | "stripe"
  | "crypto"
  | "autre";

export const MODES_PAIEMENT: ModePaiement[] = [
  "virement",
  "especes",
  "cheque",
  "cb",
  "stripe",
  "crypto",
  "autre",
];

export const LIBELLES_MODE_PAIEMENT: Record<ModePaiement, string> = {
  virement: "Virement",
  especes: "Espèces",
  cheque: "Chèque",
  cb: "Carte bancaire",
  stripe: "Stripe",
  crypto: "Crypto",
  autre: "Autre",
};

export type FournisseurPaiement =
  | "manuel"
  | "stripe"
  | "stancer"
  | "mollie"
  | "btcpay";

export type ActifCrypto =
  | "BTC"
  | "LIGHTNING"
  | "ETH"
  | "USDT"
  | "USDC"
  | "EURC";

export type ReseauCrypto =
  | "bitcoin"
  | "lightning"
  | "ethereum"
  | "polygon"
  | "tron"
  | "solana";

export type StatutCrypto =
  | "en_attente"
  | "confirme"
  | "expire"
  | "sous_paye"
  | "surpaye"
  | "rembourse";

/**
 * Traçabilité d'un paiement crypto. Les montants sont conservés en chaînes
 * décimales (pas de flottant) et le montant comptable reste en centimes EUR.
 */
export interface DetailsCrypto {
  fournisseur: Extract<FournisseurPaiement, "btcpay">;
  actif: ActifCrypto;
  reseau: ReseauCrypto;
  montantCrypto: string;
  tauxEur: string;
  dateTaux: string;
  sourceTaux: string;
  txid: string | null;
  adresse: string | null;
  confirmations: number;
  statut: StatutCrypto;
  fraisReseauCentimes: number;
}

export interface Paiement {
  id: string;
  tenantId: string;
  factureId: string | null;
  reservationId: string | null;
  echeanceId: string | null;
  externalId: string | null;
  ref: string;
  montantCentimes: Centimes;
  mode: ModePaiement;
  fournisseur?: FournisseurPaiement;
  crypto?: DetailsCrypto | null;
  /** `paiement` = encaissement ; `remboursement` = sortie liée à un paiement. */
  type?: TypePaiement;
  /** Paiement d'origine, renseigné sur un remboursement. */
  rembourseDe?: string | null;
  motif?: string | null;
  datePaiement: string; // AAAA-MM-JJ
  reference: string | null;
  notes: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export type TypePaiement = "paiement" | "remboursement";

/** Convertit un montant crypto × taux EUR en centimes, sans flottant. */
export function montantCryptoEnCentimes(
  montantCrypto: string,
  tauxEur: string,
): Centimes | null {
  const decimal = (valeur: string) => {
    const propre = valeur.trim().replace(",", ".");
    if (!/^\d+(\.\d+)?$/.test(propre)) return null;
    const [entier, fraction = ""] = propre.split(".");
    return {
      entier: BigInt(`${entier}${fraction}`),
      echelle: fraction.length,
    };
  };
  const montant = decimal(montantCrypto);
  const taux = decimal(tauxEur);
  if (!montant || !taux) return null;

  const numerateur = montant.entier * taux.entier * 100n;
  const denominateur = 10n ** BigInt(montant.echelle + taux.echelle);
  const centimes = (numerateur + denominateur / 2n) / denominateur;
  if (centimes <= 0n || centimes > BigInt(Number.MAX_SAFE_INTEGER)) return null;
  return Number(centimes);
}

export function modePaiementValide(mode: string): mode is ModePaiement {
  return MODES_PAIEMENT.includes(mode as ModePaiement);
}

export function montantPaiementValide(montantCentimes: number): boolean {
  return Number.isInteger(montantCentimes) && montantCentimes > 0;
}

export function refPaiementValide(ref: string): boolean {
  return /^[A-Za-z0-9-]{8,64}$/.test(ref);
}

export function estRemboursement(
  paiement: Pick<Paiement, "type">,
): boolean {
  return paiement.type === "remboursement";
}

/**
 * Somme des encaissements bruts. Les remboursements sont exclus : ils ne
 * réduisent pas le montant facturé, ils rendent de l'argent déjà reçu.
 */
export function totalPaiements(
  paiements: Pick<Paiement, "montantCentimes" | "type">[],
): Centimes {
  return paiements
    .filter((paiement) => !estRemboursement(paiement))
    .reduce((total, paiement) => total + paiement.montantCentimes, 0);
}

/** Somme des remboursements enregistrés. */
export function totalRemboursements(
  paiements: Pick<Paiement, "montantCentimes" | "type">[],
): Centimes {
  return paiements
    .filter((paiement) => estRemboursement(paiement))
    .reduce((total, paiement) => total + paiement.montantCentimes, 0);
}

/** Encaissements nets : ce qui reste effectivement dans la trésorerie. */
export function totalNet(
  paiements: Pick<Paiement, "montantCentimes" | "type">[],
): Centimes {
  return totalPaiements(paiements) - totalRemboursements(paiements);
}

/** Reste dû au titre de la facture, remboursements déduits. */
export function resteAPayer(
  montantTtcCentimes: Centimes,
  paiements: Pick<Paiement, "montantCentimes" | "type">[],
): Centimes {
  return Math.max(0, montantTtcCentimes - totalNet(paiements));
}

/**
 * Montant encore remboursable sur un paiement : montant encaissé moins les
 * remboursements déjà rattachés. Un remboursement ne se rembourse pas.
 */
export function montantRemboursable(
  paiement: Pick<Paiement, "montantCentimes" | "type">,
  remboursements: Pick<Paiement, "montantCentimes">[],
): Centimes {
  if (estRemboursement(paiement)) return 0;
  const deja = remboursements.reduce(
    (total, remboursement) => total + remboursement.montantCentimes,
    0,
  );
  return Math.max(0, paiement.montantCentimes - deja);
}
