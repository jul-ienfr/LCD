import { and, count, desc, eq, gte, ilike, like, lt, or, sql } from "drizzle-orm";
import type {
  AuditCriteres,
  AuditEntry,
  AuditFamille,
  AuditFiltre,
  AuditRepository,
} from "@/application/ports/audit-repository";
import { withTenant } from "../client";
import { auditLogs } from "../schema";

function versDomaine(
  row: typeof auditLogs.$inferSelect,
): AuditEntry {
  return {
    id: row.id,
    tenantId: row.tenantId,
    qui: row.qui,
    action: row.action,
    cible: row.cible,
    ref: row.ref,
    payload: row.payload,
    createdAt: row.createdAt,
  };
}

function conditions(tenantId: string, criteres: AuditCriteres = {}) {
  const base = [eq(auditLogs.tenantId, tenantId)];
  const terme = criteres.recherche?.trim();
  if (terme) {
    const motif = `%${terme}%`;
    const rechercheSql = or(
      ilike(auditLogs.action, motif),
      ilike(auditLogs.qui, motif),
      ilike(auditLogs.cible, motif),
      ilike(auditLogs.ref, motif),
    );
    if (rechercheSql) base.push(rechercheSql);
  }
  if (criteres.depuis) {
    base.push(gte(auditLogs.createdAt, criteres.depuis));
  }
  if (criteres.avant) {
    base.push(lt(auditLogs.createdAt, criteres.avant));
  }
  if (criteres.prefixe) {
    base.push(like(auditLogs.action, `${criteres.prefixe}.%`));
  }
  return and(...base);
}

export class DrizzleAuditRepository implements AuditRepository {
  async lister(
    tenantId: string,
    filtre: AuditFiltre,
  ): Promise<AuditEntry[]> {
    const limite = Math.min(Math.max(Math.trunc(filtre.limite), 1), 100);
    const decalage = Math.max(0, Math.trunc(filtre.decalage));

    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(auditLogs)
        .where(conditions(tenantId, filtre))
        .orderBy(desc(auditLogs.createdAt))
        .limit(limite)
        .offset(decalage);
      return rows.map(versDomaine);
    });
  }

  async compter(
    tenantId: string,
    criteres?: AuditCriteres,
  ): Promise<number> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select({ nombre: count() })
        .from(auditLogs)
        .where(conditions(tenantId, criteres));
      return Number(row?.nombre ?? 0);
    });
  }

  async compterParFamille(
    tenantId: string,
    depuis: Date,
    avant: Date,
  ): Promise<AuditFamille[]> {
    return withTenant(tenantId, async (tx) => {
      const famille = sql<string>`split_part(${auditLogs.action}, '.', 1)`;
      const rows = await tx
        .select({ famille, nombre: count() })
        .from(auditLogs)
        .where(conditions(tenantId, { depuis, avant }))
        .groupBy(famille)
        .orderBy(desc(count()));
      return rows.map((row) => ({
        famille: row.famille,
        nombre: Number(row.nombre),
      }));
    });
  }

  async supprimerAvant(tenantId: string, date: Date): Promise<number> {
    return withTenant(tenantId, async (tx) => {
      const supprimes = await tx
        .delete(auditLogs)
        .where(
          and(
            eq(auditLogs.tenantId, tenantId),
            lt(auditLogs.createdAt, date),
          ),
        )
        .returning({ id: auditLogs.id });
      return supprimes.length;
    });
  }
}
