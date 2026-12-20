import type { Centimes } from "@/domain/pricing";
import type {
  ActifCrypto,
  DetailsCrypto,
  ReseauCrypto,
} from "@/domain/paiement";

export interface FactureCryptoIntention {
  ref: string;
  montantCentimes: Centimes;
  devise: "EUR";
  description: string;
  redirectUrl: string;
  metadata?: Record<string, string>;
}

export interface FactureCrypto {
  id: string;
  url: string;
  statut: "ouverte" | "payee" | "expiree" | "invalide";
  expireLe?: string | null;
}

export interface EvenementCrypto {
  factureId: string;
  statut: DetailsCrypto["statut"];
  actif: ActifCrypto;
  reseau: ReseauCrypto;
  montantCrypto: string;
  tauxEur: string;
  dateTaux: string;
  sourceTaux: string;
  txid: string | null;
  adresse: string | null;
  confirmations: number;
  fraisReseauCentimes: Centimes;
  montantEurCentimes: Centimes;
  metadata: Record<string, string>;
}

/**
 * Port crypto. Implémentation par défaut : BTCPay Server (self-hosted,
 * Greenfield API). Le domaine ne connaît ni BTCPay ni ses webhooks.
 */
export interface PaiementCrypto {
  creerFacture(intention: FactureCryptoIntention): Promise<FactureCrypto>;
  verifierEtLireWebhook(
    payload: string,
    signature: string,
  ): Promise<EvenementCrypto>;
}
