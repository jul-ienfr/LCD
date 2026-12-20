import type { BrouillonAnnonce } from "@/domain/import-annonce";

export type StatutImportAnnonce = "brouillon" | "valide" | "ignore";

export interface AnnonceImportee {
  id: string;
  tenantId: string;
  urlSource: string | null;
  statut: StatutImportAnnonce;
  donnees: Record<string, unknown>;
  logementId: string | null;
  createdAt: Date;
}

export interface CreerImportAnnonceData {
  tenantId: string;
  urlSource: string | null;
  donnees: Record<string, unknown>;
}

export interface ImportAnnonceRepository {
  trouverParId(
    tenantId: string,
    importId: string,
  ): Promise<AnnonceImportee | null>;
  trouverParUrl(
    tenantId: string,
    urlSource: string,
  ): Promise<AnnonceImportee | null>;
  creer(data: CreerImportAnnonceData): Promise<AnnonceImportee>;
  mettreAJourBrouillon(
    tenantId: string,
    importId: string,
    donnees: Record<string, unknown>,
  ): Promise<AnnonceImportee>;
  marquerValide(
    tenantId: string,
    importId: string,
    logementId: string,
  ): Promise<AnnonceImportee>;
}

/**
 * Lecture réseau d'une annonce publique. L'adaptateur ne doit jamais viser
 * une plateforme dont les CGU l'interdisent : le cas d'usage filtre avant.
 */
export interface LecteurAnnonce {
  lire(url: string): Promise<string | null>;
}

export type { BrouillonAnnonce };
