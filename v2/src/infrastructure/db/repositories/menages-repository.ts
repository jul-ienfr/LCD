import { and, asc, desc, eq, gte, inArray, lte } from "drizzle-orm";
import type {
  CreerMenageData,
  EvaluerMenageData,
  MenagesRepository,
  MettreAJourMenageData,
} from "@/application/ports/menages-repository";
import type { Menage, StatutMenage, TacheMenage } from "@/domain/menage";
import { withTenant } from "../client";
import { menageTaches, menages } from "../schema";

function versDomaine(
  row: typeof menages.$inferSelect,
  taches: TacheMenage[],
): Menage {
  return {
    id: row.id,
    tenantId: row.tenantId,
    logementId: row.logementId,
    reservationId: row.reservationId,
    ref: row.ref,
    date: row.date,
    statut: row.statut as StatutMenage,
    notes: row.notes,
    score: row.score,
    coutCentimes: row.coutCentimes,
    dureeMinutes: row.dureeMinutes,
    faitLe: row.faitLe,
    probleme: row.probleme,
    taches,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class DrizzleMenagesRepository implements MenagesRepository {
  async creer(data: CreerMenageData): Promise<Menage> {
    return withTenant(data.tenantId, async (tx) => {
      const [row] = await tx
        .insert(menages)
        .values({
          tenantId: data.tenantId,
          logementId: data.logementId,
          reservationId: data.reservationId,
          ref: data.ref,
          date: data.date,
          statut: data.statut,
          notes: data.notes,
        })
        .returning();
      if (!row) throw new Error("Ménage : aucune ligne retournée.");
      if (data.taches.length > 0) {
        await tx.insert(menageTaches).values(
          data.taches.map((tache, ordre) => ({
            tenantId: data.tenantId,
            menageId: row.id,
            piece: tache.piece,
            libelle: tache.libelle,
            fait: tache.fait,
            ordre,
          })),
        );
      }
      return versDomaine(row, data.taches);
    });
  }

  async trouverParRef(
    tenantId: string,
    ref: string,
  ): Promise<Menage | null> {
    const menage = await withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(menages)
        .where(and(eq(menages.tenantId, tenantId), eq(menages.ref, ref)))
        .limit(1);
      return row ?? null;
    });
    return menage ? this.hydrater(tenantId, menage) : null;
  }

  async trouverParId(tenantId: string, id: string): Promise<Menage | null> {
    const menage = await withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(menages)
        .where(and(eq(menages.tenantId, tenantId), eq(menages.id, id)))
        .limit(1);
      return row ?? null;
    });
    return menage ? this.hydrater(tenantId, menage) : null;
  }

  async listerParPeriode(
    tenantId: string,
    debut: string,
    fin: string,
    logementIds?: readonly string[],
  ): Promise<Menage[]> {
    if (logementIds && logementIds.length === 0) return [];
    const rows = await withTenant(tenantId, (tx) =>
      tx
        .select()
        .from(menages)
        .where(
          and(
            eq(menages.tenantId, tenantId),
            gte(menages.date, debut),
            lte(menages.date, fin),
            logementIds && logementIds.length > 0
              ? inArray(menages.logementId, [...logementIds])
              : undefined,
          ),
        )
        .orderBy(asc(menages.date)),
    );
    // Les agrégats de coûts n'ont pas besoin des tâches : on évite une
    // seconde requête et on rend des ménages sans checklist.
    return rows.map((row) => versDomaine(row, []));
  }

  /**
   * Ménages d'une période avec leur checklist, en deux requêtes bornées au
   * lieu d'une par logement. Sert aux taux de checklist complète et de retard.
   */
  async listerParPeriodeAvecTaches(
    tenantId: string,
    debut: string,
    fin: string,
    logementIds?: readonly string[],
  ): Promise<Menage[]> {
    if (logementIds && logementIds.length === 0) return [];
    const rows = await withTenant(tenantId, (tx) =>
      tx
        .select()
        .from(menages)
        .where(
          and(
            eq(menages.tenantId, tenantId),
            gte(menages.date, debut),
            lte(menages.date, fin),
            logementIds && logementIds.length > 0
              ? inArray(menages.logementId, [...logementIds])
              : undefined,
          ),
        )
        .orderBy(asc(menages.date)),
    );
    if (rows.length === 0) return [];
    const taches = await withTenant(tenantId, (tx) =>
      tx
        .select()
        .from(menageTaches)
        .where(
          and(
            eq(menageTaches.tenantId, tenantId),
            inArray(
              menageTaches.menageId,
              rows.map((row) => row.id),
            ),
          ),
        )
        .orderBy(asc(menageTaches.ordre)),
    );
    return rows.map((row) =>
      versDomaine(
        row,
        taches
          .filter((tache) => tache.menageId === row.id)
          .map((tache) => ({
            piece: tache.piece,
            libelle: tache.libelle,
            fait: tache.fait,
          })),
      ),
    );
  }

  async listerParLogement(
    tenantId: string,
    logementId: string,
  ): Promise<Menage[]> {
    const rows = await withTenant(tenantId, (tx) =>
      tx
        .select()
        .from(menages)
        .where(
          and(
            eq(menages.tenantId, tenantId),
            eq(menages.logementId, logementId),
          ),
        )
        .orderBy(desc(menages.date), desc(menages.createdAt)),
    );
    if (rows.length === 0) return [];
    const taches = await withTenant(tenantId, (tx) =>
      tx
        .select()
        .from(menageTaches)
        .where(
          and(
            eq(menageTaches.tenantId, tenantId),
            inArray(
              menageTaches.menageId,
              rows.map((r) => r.id),
            ),
          ),
        )
        .orderBy(asc(menageTaches.ordre)),
    );
    return rows.map((row) =>
      versDomaine(
        row,
        taches
          .filter((t) => t.menageId === row.id)
          .map((t) => ({ piece: t.piece, libelle: t.libelle, fait: t.fait })),
      ),
    );
  }

  async mettreAJour(
    tenantId: string,
    id: string,
    data: MettreAJourMenageData,
  ): Promise<Menage> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(menages)
        .set({
          statut: data.statut,
          notes: data.notes,
          ...(data.faitLe !== undefined ? { faitLe: data.faitLe } : {}),
          ...(data.probleme !== undefined ? { probleme: data.probleme } : {}),
          updatedAt: new Date(),
        })
        .where(and(eq(menages.tenantId, tenantId), eq(menages.id, id)));
      await tx
        .delete(menageTaches)
        .where(
          and(
            eq(menageTaches.tenantId, tenantId),
            eq(menageTaches.menageId, id),
          ),
        );
      if (data.taches.length > 0) {
        await tx.insert(menageTaches).values(
          data.taches.map((tache, ordre) => ({
            tenantId,
            menageId: id,
            piece: tache.piece,
            libelle: tache.libelle,
            fait: tache.fait,
            ordre,
          })),
        );
      }
    });
    const misAJour = await this.trouverParId(tenantId, id);
    if (!misAJour) throw new Error("Ménage introuvable après mise à jour.");
    return misAJour;
  }

  async evaluer(
    tenantId: string,
    id: string,
    data: EvaluerMenageData,
  ): Promise<Menage> {
    await withTenant(tenantId, (tx) =>
      tx
        .update(menages)
        .set({
          score: data.score,
          coutCentimes: data.coutCentimes,
          dureeMinutes: data.dureeMinutes,
          updatedAt: new Date(),
        })
        .where(and(eq(menages.tenantId, tenantId), eq(menages.id, id))),
    );
    const misAJour = await this.trouverParId(tenantId, id);
    if (!misAJour) throw new Error("Ménage introuvable après évaluation.");
    return misAJour;
  }

  private async hydrater(
    tenantId: string,
    row: typeof menages.$inferSelect,
  ): Promise<Menage> {
    const taches = await withTenant(tenantId, (tx) =>
      tx
        .select()
        .from(menageTaches)
        .where(
          and(
            eq(menageTaches.tenantId, tenantId),
            eq(menageTaches.menageId, row.id),
          ),
        )
        .orderBy(asc(menageTaches.ordre)),
    );
    return versDomaine(
      row,
      taches.map((t) => ({ piece: t.piece, libelle: t.libelle, fait: t.fait })),
    );
  }
}
