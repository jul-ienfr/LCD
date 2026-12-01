import { and, asc, count, desc, eq } from "drizzle-orm";
import type {
  CommandeExtraRepository,
  CreerCommandeExtraData,
  ResultatCommandeExtra,
} from "@/application/ports/extra-repository";
import type { CommandeExtra } from "@/domain/extra";
import { withTenant } from "../client";
import { commandesExtras } from "../schema";

function versDomaine(
  row: typeof commandesExtras.$inferSelect,
): CommandeExtra {
  return {
    id: row.id,
    tenantId: row.tenantId,
    reservationId: row.reservationId,
    extraId: row.extraId,
    quantite: row.quantite,
    prixUnitaireCentimes: row.prixUnitaireCentimes,
    totalCentimes: row.totalCentimes,
    ref: row.ref,
    statut: row.statut as CommandeExtra["statut"],
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class DrizzleCommandeExtraRepository
  implements CommandeExtraRepository
{
  async creer(
    data: CreerCommandeExtraData,
  ): Promise<ResultatCommandeExtra> {
    return withTenant(data.tenantId, async (tx) => {
      const [cree] = await tx
        .insert(commandesExtras)
        .values({
          tenantId: data.tenantId,
          reservationId: data.reservationId,
          extraId: data.extraId,
          quantite: data.quantite,
          prixUnitaireCentimes: data.prixUnitaireCentimes,
          totalCentimes: data.totalCentimes,
          ref: data.ref,
        })
        .onConflictDoNothing({
          target: [commandesExtras.tenantId, commandesExtras.ref],
        })
        .returning();

      if (cree) return { commande: versDomaine(cree), cree: true };

      const [existant] = await tx
        .select()
        .from(commandesExtras)
        .where(
          and(
            eq(commandesExtras.tenantId, data.tenantId),
            eq(commandesExtras.ref, data.ref),
          ),
        )
        .limit(1);
      if (!existant) throw new Error("Commande extra idempotente introuvable.");
      return { commande: versDomaine(existant), cree: false };
    });
  }

  async listerParReservation(
    tenantId: string,
    reservationId: string,
  ): Promise<CommandeExtra[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(commandesExtras)
        .where(
          and(
            eq(commandesExtras.tenantId, tenantId),
            eq(commandesExtras.reservationId, reservationId),
          ),
        )
        .orderBy(asc(commandesExtras.createdAt));
      return rows.map(versDomaine);
    });
  }

  async listerParTenant(tenantId: string): Promise<CommandeExtra[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(commandesExtras)
        .where(eq(commandesExtras.tenantId, tenantId))
        .orderBy(asc(commandesExtras.createdAt));
      return rows.map(versDomaine);
    });
  }

  async listerPage(
    tenantId: string,
    options: { limit: number; offset: number },
  ): Promise<CommandeExtra[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(commandesExtras)
        .where(eq(commandesExtras.tenantId, tenantId))
        // Les plus récentes d'abord : c'est la commande qu'on vient de passer
        // ou de changer de statut qu'on veut voir en tête.
        .orderBy(desc(commandesExtras.createdAt), desc(commandesExtras.id))
        .limit(Math.max(1, Math.trunc(options.limit)))
        .offset(Math.max(0, Math.trunc(options.offset)));
      return rows.map(versDomaine);
    });
  }

  async compter(tenantId: string): Promise<number> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select({ total: count() })
        .from(commandesExtras)
        .where(eq(commandesExtras.tenantId, tenantId));
      return Number(row?.total ?? 0);
    });
  }

  async trouverParId(
    tenantId: string,
    id: string,
  ): Promise<CommandeExtra | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(commandesExtras)
        .where(
          and(
            eq(commandesExtras.tenantId, tenantId),
            eq(commandesExtras.id, id),
          ),
        )
        .limit(1);
      return row ? versDomaine(row) : null;
    });
  }

  async changerStatut(
    tenantId: string,
    id: string,
    statut: CommandeExtra["statut"],
  ): Promise<CommandeExtra | null> {
    await withTenant(tenantId, async (tx) => {
      await tx
        .update(commandesExtras)
        .set({ statut, updatedAt: new Date() })
        .where(
          and(
            eq(commandesExtras.tenantId, tenantId),
            eq(commandesExtras.id, id),
          ),
        );
    });
    return this.trouverParId(tenantId, id);
  }
}
