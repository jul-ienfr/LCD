import type { ProfilPrestataire } from "@/domain/prestataire";

export interface EnregistrerProfilPrestataireData {
  tenantId: string;
  userId: string;
  telephone: string | null;
  specialites: string[];
  tarifHoraireCentimes: number | null;
  zoneIds: string[];
}

/** FR-049 — annuaire des prestataires du tenant. */
export interface PrestataireRepository {
  lister(tenantId: string): Promise<ProfilPrestataire[]>;
  trouver(tenantId: string, userId: string): Promise<ProfilPrestataire | null>;
  enregistrer(
    data: EnregistrerProfilPrestataireData,
  ): Promise<ProfilPrestataire>;
}
