import { and, desc, eq, gt } from "drizzle-orm";
import { dbAdmin, withTenant } from "../client";
import { partagesRapports } from "../schema";

export interface PartageRapport {
  id: string;
  tenantId: string;
  token: string;
  debut: string;
  fin: string;
  zoneId: string | null;
  expireLe: Date;
  creePar: string | null;
  createdAt: Date;
}

function versDomaine(
  row: typeof partagesRapports.$inferSelect,
): PartageRapport {
  return {
    id: row.id,
    tenantId: row.tenantId,
    token: row.token,
    debut: row.debut,
    fin: row.fin,
    zoneId: row.zoneId,
    expireLe: row.expireLe,
    creePar: row.creePar,
    createdAt: row.createdAt,
  };
}

export class DrizzlePartagesRapportsRepository {
  async creer(input: {
    tenantId: string;
    token: string;
    debut: string;
    fin: string;
    zoneId: string | null;
    expireLe: Date;
    creePar: string | null;
  }): Promise<PartageRapport> {
    return withTenant(input.tenantId, async (tx) => {
      const [row] = await tx
        .insert(partagesRapports)
        .values(input)
        .returning();
      if (!row) throw new Error("Partage de rapport non créé.");
      return versDomaine(row);
    });
  }

  /** Trouve un partage encore valide par son jeton public. */
  async trouverParToken(token: string): Promise<PartageRapport | null> {
    if (!dbAdmin) return null;
    const [row] = await dbAdmin
      .select()
      .from(partagesRapports)
      .where(
        and(
          eq(partagesRapports.token, token),
          gt(partagesRapports.expireLe, new Date()),
        ),
      )
      .limit(1);
    return row ? versDomaine(row) : null;
  }

  async trouverValide(
    tenantId: string,
    token: string,
  ): Promise<PartageRapport | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(partagesRapports)
        .where(
          and(
            eq(partagesRapports.tenantId, tenantId),
            eq(partagesRapports.token, token),
            gt(partagesRapports.expireLe, new Date()),
          ),
        )
        .orderBy(desc(partagesRapports.createdAt))
        .limit(1);
      return row ? versDomaine(row) : null;
    });
  }

  async listerParTenant(tenantId: string): Promise<PartageRapport[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(partagesRapports)
        .where(eq(partagesRapports.tenantId, tenantId))
        .orderBy(desc(partagesRapports.createdAt));
      return rows.map(versDomaine);
    });
  }
}
