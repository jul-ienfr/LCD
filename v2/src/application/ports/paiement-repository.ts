import type {
  DetailsCrypto,
  FournisseurPaiement,
  ModePaiement,
  Paiement,
  TypePaiement,
} from "@/domain/paiement";

export interface CreerPaiementData {
  tenantId: string;
  factureId?: string | null;
  reservationId?: string | null;
  echeanceId?: string | null;
  externalId?: string | null;
  ref: string;
  montantCentimes: number;
  mode: ModePaiement;
  fournisseur?: FournisseurPaiement;
  crypto?: DetailsCrypto | null;
  type?: TypePaiement;
  rembourseDe?: string | null;
  motif?: string | null;
  datePaiement: string;
  reference?: string | null;
  notes?: string | null;
}

export interface ResultatPaiement {
  paiement: Paiement;
  cree: boolean;
}

export interface PaiementRepository {
  creer(data: CreerPaiementData): Promise<ResultatPaiement>;
  trouverParId(tenantId: string, paiementId: string): Promise<Paiement | null>;
  trouverParRef(tenantId: string, ref: string): Promise<Paiement | null>;
  /** Remboursements rattachés à un paiement d'origine. */
  listerRemboursements(
    tenantId: string,
    paiementId: string,
  ): Promise<Paiement[]>;
  listerParFacture(tenantId: string, factureId: string): Promise<Paiement[]>;
  listerParReservation(
    tenantId: string,
    reservationId: string,
  ): Promise<Paiement[]>;
  listerParMois(
    tenantId: string,
    debut: string,
    fin: string,
    zoneId?: string,
  ): Promise<Paiement[]>;
}
