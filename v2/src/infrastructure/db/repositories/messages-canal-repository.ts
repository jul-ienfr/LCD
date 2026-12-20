import { and, asc, desc, eq, isNull } from "drizzle-orm";
import type {
  CreerMessageCanalData,
  MessagesCanalRepositoryPort,
} from "@/application/ports/messages-canal-repository";
import type { CanalFil, SensMessage } from "@/domain/fil-voyageur";
import type { MessageCanalStocke } from "@/domain/message-canal";
import { withTenant } from "../client";
import { messagesCanal } from "../schema";

function versMessage(
  row: typeof messagesCanal.$inferSelect,
): MessageCanalStocke {
  return {
    id: row.id,
    tenantId: row.tenantId,
    filId: row.filId,
    canal: row.canal as CanalFil,
    sens: row.sens as SensMessage,
    externalId: row.externalId,
    expediteur: row.expediteur,
    destinataire: row.destinataire,
    contenu: row.contenu,
    mediaId: row.mediaId,
    mediaType: row.mediaType,
    mediaMime: row.mediaMime,
    statut: row.statut,
    recuLe: row.recuLe,
    luAt: row.luAt,
    createdAt: row.createdAt,
  };
}

export class DrizzleMessagesCanalRepository
  implements MessagesCanalRepositoryPort
{
  async creer(data: CreerMessageCanalData): Promise<MessageCanalStocke> {
    return withTenant(data.tenantId, async (tx) => {
      const [row] = await tx
        .insert(messagesCanal)
        .values({
          tenantId: data.tenantId,
          filId: data.filId,
          canal: data.canal,
          sens: data.sens,
          externalId: data.externalId ?? null,
          expediteur: data.expediteur ?? null,
          destinataire: data.destinataire ?? null,
          contenu: data.contenu,
          mediaId: data.mediaId ?? null,
          mediaType: data.mediaType ?? null,
          mediaMime: data.mediaMime ?? null,
          statut: data.statut ?? (data.sens === "entrant" ? "recu" : "envoye"),
          recuLe: data.recuLe ?? new Date(),
          luAt: data.sens === "sortant" ? new Date() : (data.luAt ?? null),
        })
        .returning();
      if (!row) throw new Error("Message canal : aucune ligne retournée.");
      return versMessage(row);
    });
  }

  async trouverParExternalId(
    tenantId: string,
    canal: "whatsapp" | "ota",
    externalId: string,
  ): Promise<MessageCanalStocke | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select()
        .from(messagesCanal)
        .where(
          and(
            eq(messagesCanal.tenantId, tenantId),
            eq(messagesCanal.canal, canal),
            eq(messagesCanal.externalId, externalId),
          ),
        )
        .limit(1);
      return row ? versMessage(row) : null;
    });
  }

  async listerParFil(
    tenantId: string,
    filId: string,
    limite = 500,
  ): Promise<MessageCanalStocke[]> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .select()
        .from(messagesCanal)
        .where(
          and(
            eq(messagesCanal.tenantId, tenantId),
            eq(messagesCanal.filId, filId),
          ),
        )
        .orderBy(asc(messagesCanal.recuLe))
        .limit(limite);
      return rows.map(versMessage);
    });
  }

  /** Dernier message entrant d'un canal : base de la fenêtre de 24 h. */
  async dernierEntrantLe(
    tenantId: string,
    filId: string,
    canal: "whatsapp" | "ota",
  ): Promise<Date | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select({ recuLe: messagesCanal.recuLe })
        .from(messagesCanal)
        .where(
          and(
            eq(messagesCanal.tenantId, tenantId),
            eq(messagesCanal.filId, filId),
            eq(messagesCanal.canal, canal),
            eq(messagesCanal.sens, "entrant"),
          ),
        )
        .orderBy(desc(messagesCanal.recuLe))
        .limit(1);
      return row?.recuLe ?? null;
    });
  }

  async marquerLus(tenantId: string, filId: string): Promise<number> {
    return withTenant(tenantId, async (tx) => {
      const rows = await tx
        .update(messagesCanal)
        .set({ luAt: new Date() })
        .where(
          and(
            eq(messagesCanal.tenantId, tenantId),
            eq(messagesCanal.filId, filId),
            eq(messagesCanal.sens, "entrant"),
            isNull(messagesCanal.luAt),
          ),
        )
        .returning({ id: messagesCanal.id });
      return rows.length;
    });
  }

  async mettreAJourStatut(
    tenantId: string,
    externalId: string,
    statut: string,
  ): Promise<MessageCanalStocke | null> {
    return withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .update(messagesCanal)
        .set({ statut })
        .where(
          and(
            eq(messagesCanal.tenantId, tenantId),
            eq(messagesCanal.externalId, externalId),
          ),
        )
        .returning();
      return row ? versMessage(row) : null;
    });
  }
}
