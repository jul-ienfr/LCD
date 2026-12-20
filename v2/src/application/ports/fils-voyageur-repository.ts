import type {
  CanalFil,
  ConsentementsFil,
  FilVoyageur,
  ResumeFil,
  SensMessage,
  StatutFil,
} from "@/domain/fil-voyageur";

export interface CreerFilData {
  tenantId: string;
  logementId?: string | null;
  reservationId?: string | null;
  voyageurNom: string;
  voyageurEmail?: string | null;
  voyageurTelephone?: string | null;
  langue?: string;
  cleRegroupement: string;
  consentements?: ConsentementsFil;
}

export interface MettreAJourFilData {
  logementId?: string | null;
  reservationId?: string | null;
  voyageurNom?: string;
  voyageurEmail?: string | null;
  voyageurTelephone?: string | null;
  langue?: string;
  statut?: StatutFil;
  assigneA?: string | null;
  consentements?: ConsentementsFil;
  dernierMessageAt?: Date | null;
}

export interface MettreAJourMessageData {
  statut?: string;
  envoyeAt?: Date | null;
  externalId?: string | null;
  luAt?: Date | null;
  contenu?: string;
}

/** Agrégat des messages d'un fil, pour les listes qui n'affichent qu'un résumé. */
export type ResumeMessagesFil = ResumeFil<MessageFil>;

export interface CreerPieceJointeData {
  tenantId: string;
  messageId: string;
  nomFichier: string;
  typeMime: string;
  tailleOctets: number;
  cleStockage: string;
}

export interface PieceJointeMessage {
  id: string;
  tenantId: string;
  messageId: string;
  nomFichier: string;
  typeMime: string;
  tailleOctets: number;
  cleStockage: string;
  createdAt: Date;
}

export interface CreerMessageFilData {
  tenantId: string;
  filId: string;
  ref: string;
  canal: CanalFil;
  sens: SensMessage;
  contenu: string;
  destinataire?: string | null;
  expediteur?: string | null;
  externalId?: string | null;
  statut?: string;
  envoyeAt?: Date | null;
}

export interface MessageFil {
  id: string;
  tenantId: string;
  filId: string;
  /** Logement rattaché, pour les agrégats par périmètre. */
  logementId?: string | null;
  ref: string;
  canal: CanalFil;
  sens: SensMessage;
  contenu: string;
  destinataire: string | null;
  expediteur: string | null;
  externalId: string | null;
  statut: string;
  envoyeAt: Date | null;
  luAt: Date | null;
  createdAt: Date;
}

export interface FilsVoyageurRepository {
  creer(data: CreerFilData): Promise<FilVoyageur>;
  trouverParId(tenantId: string, id: string): Promise<FilVoyageur | null>;
  trouverParCle(
    tenantId: string,
    cleRegroupement: string,
  ): Promise<FilVoyageur | null>;
  trouverParReservation(
    tenantId: string,
    reservationId: string,
  ): Promise<FilVoyageur | null>;
  /** Regroupe par email ou téléphone, tous canaux confondus. */
  trouverParContact(
    tenantId: string,
    contact: { email?: string | null; telephone?: string | null },
  ): Promise<FilVoyageur | null>;
  listerParTenant(
    tenantId: string,
    filtre?: {
      statut?: StatutFil;
      logementId?: string;
      recherche?: string;
      assigneA?: string | null;
    },
  ): Promise<FilVoyageur[]>;
  mettreAJour(
    tenantId: string,
    id: string,
    data: MettreAJourFilData,
  ): Promise<FilVoyageur | null>;
  supprimer(tenantId: string, id: string): Promise<boolean>;
  creerMessage(data: CreerMessageFilData): Promise<MessageFil>;
  trouverMessageParRef(
    tenantId: string,
    ref: string,
  ): Promise<MessageFil | null>;
  trouverMessageParId(
    tenantId: string,
    id: string,
  ): Promise<MessageFil | null>;
  listerMessages(tenantId: string, filId: string): Promise<MessageFil[]>;
  /**
   * Résumé des messages de plusieurs fils en une seule requête (FR-027) :
   * compteurs de non-lus entrant et de brouillons, plus le dernier message.
   * Évite le N+1 de la liste des notifications (`listerMessages` par fil).
   */
  resumerMessagesParFils(
    tenantId: string,
    filIds: readonly string[],
  ): Promise<Map<string, ResumeMessagesFil>>;
  marquerMessagesLus(tenantId: string, filId: string): Promise<number>;
  trouverMessageParExternalId(
    tenantId: string,
    canal: CanalFil,
    externalId: string,
  ): Promise<MessageFil | null>;
  creerPieceJointe(data: CreerPieceJointeData): Promise<PieceJointeMessage>;
  mettreAJourMessage(
    tenantId: string,
    messageId: string,
    data: MettreAJourMessageData,
  ): Promise<MessageFil | null>;
  listerPiecesJointes(
    tenantId: string,
    messageId: string,
  ): Promise<PieceJointeMessage[]>;
  /**
   * Pièces jointes de plusieurs messages en une seule requête (FR-027) :
   * évite un `listerPiecesJointes` par message à l'ouverture d'un fil.
   * Les identifiants sans pièce jointe sont absents de la map.
   */
  listerPiecesJointesParMessages(
    tenantId: string,
    messageIds: readonly string[],
  ): Promise<Map<string, PieceJointeMessage[]>>;
  trouverPieceJointe(
    tenantId: string,
    id: string,
  ): Promise<PieceJointeMessage | null>;
  supprimerPieceJointe(tenantId: string, id: string): Promise<boolean>;
}
