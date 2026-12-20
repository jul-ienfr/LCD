import { and, asc, eq } from "drizzle-orm";
import type {
  CreerRecommandationLieuData,
  RecommandationsGuideRepository,
} from "@/application/ports/recommandations-guide-repository";
import type {
  CategorieLieu,
  RecommandationLieu,
} from "@/domain/recommandation-guide";
import { withTenant } from "../client";
import { recommandationsGuide } from "../schema";

function versDomaine(
  row: typeof recommandationsGuide.$inferSelect,
): RecommandationLieu {
  return {
    id: row.id,
    tenantId: row.tenantId,
    logementId: row.logementId,
    nom: row.nom,
    categorie: row.categorie as CategorieLieu,
    adresse: row.adresse,
    url: row.url,
    description: row.description,
    visibleGuide: row.visibleGuide,
    ordre: row.ordre,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class DrizzleRecommandationsGuideRepository
  implements RecommandationsGuideRepository
{
  async listerParLogement(
    tenantId: string,
    logementId: string,
  ): Promise<RecommandationLieu[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(recommandationsGuide)
        .where(
          and(
            eq(recommandationsGuide.tenantId, tenantId),
            eq(recommandationsGuide.logementId, logementId),
          ),
        )
        .orderBy(
          asc(recommandationsGuide.ordre),
          asc(recommandationsGuide.nom),
        );
      return rows.map(versDomaine);
    });
  }

  async creer(
    data: CreerRecommandationLieuData,
  ): Promise<RecommandationLieu> {
    return withTenant(data.tenantId, async (tx) => {
      const [row] = await tx
        .insert(recommandationsGuide)
        .values({
          tenantId: data.tenantId,
          logementId: data.logementId,
          nom: data.nom.trim(),
          categorie: data.categorie,
          adresse: data.adresse?.trim() || null,
          url: data.url?.trim() || null,
          description: data.description?.trim() || null,
          visibleGuide: data.visibleGuide ?? true,
          ordre: data.ordre ?? 0,
        })
        .returning();
      return versDomaine(row!);
    });
  }

  async basculerVisibilite(
    tenantId: string,
    id: string,
  ): Promise<RecommandationLieu | null> {
    return withTenant(tenantId, async (tx) => {
      const [existant] = await tx
        .select()
        .from(recommandationsGuide)
        .where(
          and(
            eq(recommandationsGuide.tenantId, tenantId),
            eq(recommandationsGuide.id, id),
          ),
        )
        .limit(1);
      if (!existant) return null;
      const [row] = await tx
        .update(recommandationsGuide)
        .set({
          visibleGuide: !existant.visibleGuide,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(recommandationsGuide.tenantId, tenantId),
            eq(recommandationsGuide.id, id),
          ),
        )
        .returning();
      return row ? versDomaine(row) : null;
    });
  }

  async supprimer(tenantId: string, id: string): Promise<boolean> {
    return withTenant(tenantId, async (tx) => {
      const supprimees = await tx
        .delete(recommandationsGuide)
        .where(
          and(
            eq(recommandationsGuide.tenantId, tenantId),
            eq(recommandationsGuide.id, id),
          ),
        )
        .returning({ id: recommandationsGuide.id });
      return supprimees.length > 0;
    });
  }
}
