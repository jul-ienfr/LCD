import type { TenantId } from "./tenant";

export interface Blocage {
  id: string;
  tenantId: TenantId;
  logementId: string;
  ref: string;
  debut: string; // AAAA-MM-JJ
  fin: string; // exclusive
  source: string;
  motif: string | null;
  /** Spec 008 : qui a posé le blocage ; null pour un import OTA. */
  acteurId?: string | null;
  fluxIcsId: string | null;
  createdAt: Date;
  updatedAt: Date;
}
