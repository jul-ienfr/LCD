import type { CategorieLieu, RecommandationLieu } from "@/domain/recommandation-guide";

export interface CreerRecommandationLieuData {
  tenantId: string;
  logementId: string;
  nom: string;
  categorie: CategorieLieu;
  adresse?: string | null;
  url?: string | null;
  description?: string | null;
  visibleGuide?: boolean;
  ordre?: number;
}

export interface RecommandationsGuideRepository {
  listerParLogement(
    tenantId: string,
    logementId: string,
  ): Promise<RecommandationLieu[]>;
  creer(data: CreerRecommandationLieuData): Promise<RecommandationLieu>;
  basculerVisibilite(
    tenantId: string,
    id: string,
  ): Promise<RecommandationLieu | null>;
  supprimer(tenantId: string, id: string): Promise<boolean>;
}
