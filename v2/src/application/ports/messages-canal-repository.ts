import type { CanalFil, SensMessage } from "@/domain/fil-voyageur";
import type { MessageCanalStocke } from "@/domain/message-canal";

export interface CreerMessageCanalData {
  tenantId: string;
  filId: string;
  canal: "whatsapp" | "ota";
  sens: SensMessage;
  externalId?: string | null;
  expediteur?: string | null;
  destinataire?: string | null;
  contenu: string;
  mediaId?: string | null;
  mediaType?: string | null;
  mediaMime?: string | null;
  statut?: string;
  recuLe?: Date;
  luAt?: Date | null;
}

export interface MessagesCanalRepositoryPort {
  creer(data: CreerMessageCanalData): Promise<MessageCanalStocke>;
  trouverParExternalId(
    tenantId: string,
    canal: "whatsapp" | "ota",
    externalId: string,
  ): Promise<MessageCanalStocke | null>;
  listerParFil(
    tenantId: string,
    filId: string,
    limite?: number,
  ): Promise<MessageCanalStocke[]>;
  /** Dernier message entrant du canal : base de la fenêtre de 24 h. */
  dernierEntrantLe(
    tenantId: string,
    filId: string,
    canal: "whatsapp" | "ota",
  ): Promise<Date | null>;
  marquerLus(tenantId: string, filId: string): Promise<number>;
  mettreAJourStatut(
    tenantId: string,
    externalId: string,
    statut: string,
  ): Promise<MessageCanalStocke | null>;
}

export type { CanalFil };
