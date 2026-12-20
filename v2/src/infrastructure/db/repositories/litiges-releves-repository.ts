import { and, desc, eq } from "drizzle-orm";
import type {
  LitigeReleve,
  MotifLitige,
  StatutLitige,
} from "@/domain/litige-releve";
import { withTenant } from "../client";
import { litigesReleves } from "../schema";

function versDomaine(
  row: typeof litigesReleves.$inferSelect,
): LitigeReleve {
  return {
    id: row.id,
    tenantId: row.tenantId,
    releveId: row.releveId,
    proprietaireId: row.proprietaireId,
    motif: row.motif as MotifLitige,
    description: row.description,
    statut: row.statut as StatutLitige,
    resolution: row.resolution,
    resoluLe: row.resoluLe,
    resoluPar: row.resoluPar,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class DrizzleLitigesRelevesRepository {
  async creer(input: {
    tenantId: string;
    releveId: string;
    proprietaireId: string;
    motif: MotifLitige;
    description: string;
  }): Promise<LitigeReleve> {
    return withTenant(input.tenantId, async (tx) => {
      const [cree] = await tx
        .insert(litigesReleves)
        .values({
          tenantId: input.tenantId,
          releveId: input.releveId,
          proprietaireId: input.proprietaireId,
          motif: input.motif,
          description: input.description,
        })
        .onConflictDoNothing({
          target: [litigesReleves.tenantId, litigesReleves.releveId],
        })
        .returning();
      if (cree) return versDomaine(cree);
      const existant = await tx
        .select()
        .from(litigesReleves)
        .where(
          and(
            eq(litigesReleves.tenantId, input.tenantId),
            eq(litigesReleves.releveId, input.releveId),
          ),
        )
        .limit(1);
      if (!existant[0]) {
        throw new Error("Litige introuvable après conflit d'unicité.");
      }
      return versDomaine(existant[0]);
    });
  }

  async trouverParReleve(
    tenantId: string,
    releveId: string,
  ): Promise<LitigeReleve | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(litigesReleves)
        .where(
          and(
            eq(litigesReleves.tenantId, tenantId),
            eq(litigesReleves.releveId, releveId),
          ),
        )
        .limit(1);
      return row ? versDomaine(row) : null;
    });
  }

  async listerParProprietaire(
    tenantId: string,
    proprietaireId: string,
  ): Promise<LitigeReleve[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(litigesReleves)
        .where(
          and(
            eq(litigesReleves.tenantId, tenantId),
            eq(litigesReleves.proprietaireId, proprietaireId),
          ),
        )
        .orderBy(desc(litigesReleves.createdAt));
      return rows.map(versDomaine);
    });
  }

  async listerParTenant(
    tenantId: string,
    limite = 200,
  ): Promise<LitigeReleve[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(litigesReleves)
        .where(eq(litigesReleves.tenantId, tenantId))
        .orderBy(desc(litigesReleves.createdAt))
        .limit(Math.min(Math.max(1, limite), 500));
      return rows.map(versDomaine);
    });
  }

  async resoudre(
    tenantId: string,
    litigeId: string,
    input: {
      statut: Extract<StatutLitige, "accepte" | "refuse">;
      resolution: string;
      resoluPar: string;
    },
  ): Promise<LitigeReleve | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .update(litigesReleves)
        .set({
          statut: input.statut,
          resolution: input.resolution,
          resoluLe: new Date(),
          resoluPar: input.resoluPar,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(litigesReleves.tenantId, tenantId),
            eq(litigesReleves.id, litigeId),
          ),
        )
        .returning();
      return row ? versDomaine(row) : null;
    });
  }
}