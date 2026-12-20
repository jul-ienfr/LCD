import { and, asc, eq } from "drizzle-orm";
import type {
  AnnonceImportee,
  CreerImportAnnonceData,
  ImportAnnonceRepository,
  StatutImportAnnonce,
} from "@/application/ports/import-annonce-repository";
import { withTenant } from "../client";
import { importAnnonces } from "../schema";

function versDomaine(
  row: typeof importAnnonces.$inferSelect,
): AnnonceImportee {
  return {
    id: row.id,
    tenantId: row.tenantId,
    urlSource: row.urlSource,
    statut: row.statut as StatutImportAnnonce,
    donnees: row.donnees,
    logementId: row.logementId,
    createdAt: row.createdAt,
  };
}

export class DrizzleImportAnnonceRepository implements ImportAnnonceRepository {
  async trouverParId(
    tenantId: string,
    importId: string,
  ): Promise<AnnonceImportee | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(importAnnonces)
        .where(
          and(
            eq(importAnnonces.tenantId, tenantId),
            eq(importAnnonces.id, importId),
          ),
        )
        .limit(1);
      return row ? versDomaine(row) : null;
    });
  }

  async trouverParUrl(
    tenantId: string,
    urlSource: string,
  ): Promise<AnnonceImportee | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(importAnnonces)
        .where(
          and(
            eq(importAnnonces.tenantId, tenantId),
            eq(importAnnonces.urlSource, urlSource),
          ),
        )
        .orderBy(asc(importAnnonces.createdAt))
        .limit(1);
      return row ? versDomaine(row) : null;
    });
  }

  async creer(data: CreerImportAnnonceData): Promise<AnnonceImportee> {
    return withTenant(data.tenantId, async (tx) => {
      const [row] = await tx
        .insert(importAnnonces)
        .values({
          tenantId: data.tenantId,
          urlSource: data.urlSource,
          donnees: data.donnees,
          statut: "brouillon",
        })
        .returning();
      return versDomaine(row!);
    });
  }

  async mettreAJourBrouillon(
    tenantId: string,
    importId: string,
    donnees: Record<string, unknown>,
  ): Promise<AnnonceImportee> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .update(importAnnonces)
        .set({ donnees })
        .where(
          and(
            eq(importAnnonces.tenantId, tenantId),
            eq(importAnnonces.id, importId),
          ),
        )
        .returning();
      if (!row) throw new Error("Import d'annonce introuvable.");
      return versDomaine(row);
    });
  }

  async marquerValide(
    tenantId: string,
    importId: string,
    logementId: string,
  ): Promise<AnnonceImportee> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .update(importAnnonces)
        .set({ statut: "valide", logementId })
        .where(
          and(
            eq(importAnnonces.tenantId, tenantId),
            eq(importAnnonces.id, importId),
          ),
        )
        .returning();
      if (!row) throw new Error("Import d'annonce introuvable.");
      return versDomaine(row);
    });
  }
}
