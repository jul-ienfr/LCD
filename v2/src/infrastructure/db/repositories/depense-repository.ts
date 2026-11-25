import { and, desc, eq, gte, lte, type SQL } from "drizzle-orm";
import type {
  CategorieDepense,
  Depense,
  DepenseInput,
  ImputationDepense,
} from "@/domain/depense";
import { withTenant } from "../client";
import { depenses } from "../schema";

function versDomaine(row: typeof depenses.$inferSelect): Depense {
  return {
    id: row.id,
    tenantId: row.tenantId,
    logementId: row.logementId,
    proprietaireId: row.proprietaireId,
    imputation: row.imputation as ImputationDepense,
    categorie: row.categorie as CategorieDepense,
    libelle: row.libelle,
    montantCentimes: row.montantCentimes,
    dateDepense: row.dateDepense,
    justificatif:
      row.justificatifCle && row.justificatifNom
        ? {
            cle: row.justificatifCle,
            nom: row.justificatifNom,
            type: row.justificatifType ?? "application/octet-stream",
            taille: row.justificatifTaille ?? 0,
          }
        : null,
    note: row.note,
    creePar: row.creePar,
  };
}

export interface FiltresDepense {
  du: string;
  au: string;
  logementId?: string | null;
  proprietaireId?: string | null;
  categorie?: string | null;
  limite?: number;
}

export class DrizzleDepenseRepository {
  async lister(tenantId: string, filtres: FiltresDepense): Promise<Depense[]> {
    return withTenant(tenantId, async (tx) => {
      const conditions: SQL[] = [
        eq(depenses.tenantId, tenantId),
        gte(depenses.dateDepense, filtres.du),
        lte(depenses.dateDepense, filtres.au),
      ];
      if (filtres.logementId) {
        conditions.push(eq(depenses.logementId, filtres.logementId));
      }
      if (filtres.proprietaireId) {
        conditions.push(eq(depenses.proprietaireId, filtres.proprietaireId));
      }
      if (filtres.categorie) {
        conditions.push(eq(depenses.categorie, filtres.categorie));
      }
      const rows = await tx
        .select()
        .from(depenses)
        .where(and(...conditions))
        .orderBy(desc(depenses.dateDepense), desc(depenses.createdAt))
        .limit(Math.min(filtres.limite ?? 500, 1000));
      return rows.map(versDomaine);
    });
  }

  async creer(input: DepenseInput): Promise<Depense> {
    return withTenant(input.tenantId, async (tx) => {
      const [row] = await tx
        .insert(depenses)
        .values({
          tenantId: input.tenantId,
          logementId: input.logementId,
          proprietaireId: input.proprietaireId,
          imputation: input.imputation,
          categorie: input.categorie,
          libelle: input.libelle,
          montantCentimes: input.montantCentimes,
          dateDepense: input.dateDepense,
          justificatifCle: input.justificatif?.cle ?? null,
          justificatifNom: input.justificatif?.nom ?? null,
          justificatifType: input.justificatif?.type ?? null,
          justificatifTaille: input.justificatif?.taille ?? null,
          note: input.note ?? null,
          creePar: input.creePar ?? null,
        })
        .returning();
      return versDomaine(row!);
    });
  }

  async trouver(tenantId: string, id: string): Promise<Depense | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(depenses)
        .where(and(eq(depenses.tenantId, tenantId), eq(depenses.id, id)))
        .limit(1);
      return row ? versDomaine(row) : null;
    });
  }

  async supprimer(tenantId: string, id: string): Promise<Depense | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .delete(depenses)
        .where(and(eq(depenses.tenantId, tenantId), eq(depenses.id, id)))
        .returning();
      return row ? versDomaine(row) : null;
    });
  }
}
