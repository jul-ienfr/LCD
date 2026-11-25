import { and, asc, eq } from "drizzle-orm";
import type { ZoneInput, ZoneOperationnelle } from "@/domain/zone";
import { withTenant } from "../client";
import { zonesOperationnelles } from "../schema";

function versDomaine(
  row: typeof zonesOperationnelles.$inferSelect,
): ZoneOperationnelle {
  return {
    id: row.id,
    tenantId: row.tenantId,
    nom: row.nom,
    couleur: row.couleur,
    description: row.description,
  };
}

export class DrizzleZoneRepository {
  async lister(tenantId: string): Promise<ZoneOperationnelle[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(zonesOperationnelles)
        .where(eq(zonesOperationnelles.tenantId, tenantId))
        .orderBy(asc(zonesOperationnelles.nom));
      return rows.map(versDomaine);
    });
  }

  async creer(input: ZoneInput): Promise<ZoneOperationnelle> {
    return withTenant(input.tenantId, async (tx) => {
      const [row] = await tx
        .insert(zonesOperationnelles)
        .values({
          tenantId: input.tenantId,
          nom: input.nom.trim(),
          couleur: input.couleur || null,
          description: input.description?.trim() || null,
        })
        .returning();
      return versDomaine(row!);
    });
  }

  async modifier(
    tenantId: string,
    id: string,
    input: Omit<ZoneInput, "tenantId">,
  ): Promise<ZoneOperationnelle | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .update(zonesOperationnelles)
        .set({
          nom: input.nom.trim(),
          couleur: input.couleur || null,
          description: input.description?.trim() || null,
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(zonesOperationnelles.tenantId, tenantId),
            eq(zonesOperationnelles.id, id),
          ),
        )
        .returning();
      return row ? versDomaine(row) : null;
    });
  }

  async supprimer(tenantId: string, id: string): Promise<boolean> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .delete(zonesOperationnelles)
        .where(
          and(
            eq(zonesOperationnelles.tenantId, tenantId),
            eq(zonesOperationnelles.id, id),
          ),
        )
        .returning({ id: zonesOperationnelles.id });
      return rows.length > 0;
    });
  }
}
