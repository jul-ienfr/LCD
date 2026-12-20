import { and, asc, eq, gte, lte, sql } from "drizzle-orm";
import { withTenant } from "../client";
import { statistiquesSnapshots } from "../schema";

export interface SnapshotKpi {
  date: string;
  kpi: string;
  valeur: number;
}

export class DrizzleStatistiquesSnapshotsRepository {
  async enregistrer(
    tenantId: string,
    date: string,
    kpis: Record<string, number>,
  ): Promise<void> {
    const lignes = Object.entries(kpis).map(([kpi, valeur]) => ({
      tenantId,
      date,
      kpi,
      valeur,
    }));
    if (lignes.length === 0) return;
    await withTenant(tenantId, async (tx) => {
      await tx
        .insert(statistiquesSnapshots)
        .values(lignes)
        .onConflictDoUpdate({
          target: [
            statistiquesSnapshots.tenantId,
            statistiquesSnapshots.date,
            statistiquesSnapshots.kpi,
          ],
          set: { valeur: sql`excluded.valeur` },
        });
    });
  }

  async lister(
    tenantId: string,
    debut: string,
    fin: string,
  ): Promise<SnapshotKpi[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select({
          date: statistiquesSnapshots.date,
          kpi: statistiquesSnapshots.kpi,
          valeur: statistiquesSnapshots.valeur,
        })
        .from(statistiquesSnapshots)
        .where(
          and(
            eq(statistiquesSnapshots.tenantId, tenantId),
            gte(statistiquesSnapshots.date, debut),
            lte(statistiquesSnapshots.date, fin),
          ),
        )
        .orderBy(asc(statistiquesSnapshots.date), asc(statistiquesSnapshots.kpi));
      return rows.map((row) => ({ ...row, valeur: Number(row.valeur) }));
    });
  }
}
