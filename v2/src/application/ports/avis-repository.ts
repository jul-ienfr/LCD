import type { Avis, SourceAvis, StatutAvis } from "@/domain/avis";

export interface CreerAvisData {
  tenantId: string;
  logementId: string;
  reservationId?: string | null;
  ref: string;
  nom: string;
  note: number;
  commentaire: string;
  source?: SourceAvis;
  externalId?: string | null;
  dateExterne?: string | null;
}

export interface AvisRepository {
  creer(data: CreerAvisData): Promise<Avis>;
  trouverParReservation(
    tenantId: string,
    reservationId: string,
  ): Promise<Avis | null>;
  trouverParExterne(
    tenantId: string,
    source: SourceAvis,
    externalId: string,
  ): Promise<Avis | null>;
  listerParTenant(tenantId: string): Promise<Avis[]>;
  listerPubliesParLogement(
    tenantId: string,
    logementId: string,
  ): Promise<Avis[]>;
  changerStatut(
    tenantId: string,
    id: string,
    statut: StatutAvis,
  ): Promise<Avis | null>;
  repondre(
    tenantId: string,
    id: string,
    reponse: string,
  ): Promise<Avis | null>;
}
