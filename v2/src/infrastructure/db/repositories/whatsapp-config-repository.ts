import { eq, sql as drizzleSql } from "drizzle-orm";
import { db, withTenant } from "../client";
import { whatsappConfigs } from "../schema";

export interface WhatsappConfig {
  id: string;
  tenantId: string;
  phoneNumberId: string;
  actif: boolean;
  createdAt: Date;
  updatedAt: Date;
}

function versConfig(
  row: typeof whatsappConfigs.$inferSelect,
): WhatsappConfig {
  return {
    id: row.id,
    tenantId: row.tenantId,
    phoneNumberId: row.phoneNumberId,
    actif: row.actif,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class DrizzleWhatsappConfigRepository {
  async trouverParTenant(tenantId: string): Promise<WhatsappConfig | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(whatsappConfigs)
        .where(eq(whatsappConfigs.tenantId, tenantId))
        .limit(1);
      return row ? versConfig(row) : null;
    });
  }

  /**
   * Résout le tenant d'un webhook. La fonction SQL `SECURITY DEFINER` est la
   * seule lecture cross-tenant : elle ne renvoie que les configurations
   * actives, sans exposer le reste de la table.
   */
  async tenantPourPhoneNumberId(
    phoneNumberId: string,
  ): Promise<string | null> {
    const resultat = await db.execute(
      drizzleSql`select public.tenant_pour_phone_number_id(${phoneNumberId}) as tenant_id`,
    );
    const row = (resultat as unknown as { tenant_id?: string | null }[])[0];
    return row?.tenant_id ?? null;
  }

  async enregistrer(data: {
    tenantId: string;
    phoneNumberId: string;
    actif?: boolean;
  }): Promise<WhatsappConfig> {
    const phoneNumberId = data.phoneNumberId.trim();
    if (!phoneNumberId) {
      throw new Error("WhatsApp : phone_number_id vide.");
    }
    return withTenant(data.tenantId, async (tx) => {
      const [row] = await tx
        .insert(whatsappConfigs)
        .values({
          tenantId: data.tenantId,
          phoneNumberId,
          actif: data.actif ?? false,
        })
        .onConflictDoUpdate({
          target: whatsappConfigs.tenantId,
          set: { phoneNumberId, actif: data.actif ?? false },
        })
        .returning();
      if (!row) throw new Error("WhatsApp : aucune configuration retournée.");
      return versConfig(row);
    });
  }

  async basculer(tenantId: string, actif: boolean): Promise<WhatsappConfig | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .update(whatsappConfigs)
        .set({ actif })
        .where(eq(whatsappConfigs.tenantId, tenantId))
        .returning();
      return row ? versConfig(row) : null;
    });
  }
}
