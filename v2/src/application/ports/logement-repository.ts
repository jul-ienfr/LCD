import type {
  Logement,
  ModeReservationLogement,
  PublicationLogement,
  StatutLogement,
} from "@/domain/logement";
import type { StrategiePrix } from "@/domain/strategie-prix";
import type { TenantId } from "@/domain/tenant";

export interface CreerLogementData {
  tenantId: TenantId;
  code: string;
  nom: string;
  adresse?: string;
  modeReservation?: ModeReservationLogement;
  capaciteMax?: number | null;
}

/**
 * Port de persistance des logements. L'implémentation Drizzle vit dans
 * infrastructure/db ; les tests utilisent un dépôt mémoire.
 */
export interface GuideLogementData {
  checkinHeure: string | null;
  checkinInstructions: string | null;
  wifiSsid: string | null;
  wifiPassword: string | null;
  regles: string | null;
  urgenceTel: string | null;
  guideTexte: string | null;
  guidePartenaireNom: string | null;
  guidePartenaireUrl: string | null;
}

/** Clé WiFi invité posée sur la box, à persister avec son suivi. */
export interface WifiInviteLogementData {
  ssid: string;
  cle: string;
  externalId: string | null;
  expireLe: Date | null;
}

/** Réseau principal de la box (propriétaire), stocké par logement. */
export interface WifiPrincipalLogementData {
  ssid: string;
  password: string;
}

export interface EnregistrementLogementData {
  numeroEnregistrement: string | null;
  enregistrementObligatoire: boolean;
}

/**
 * Port séparé pour le numéro d'enregistrement (spec 011, FR-015) : comme la
 * prolongation, l'écriture n'impose pas de méthode aux doublures existantes
 * qui n'en ont pas besoin.
 */
export interface EnregistrementLogementRepository {
  trouverParId(tenantId: TenantId, id: string): Promise<Logement | null>;
  definirEnregistrement(
    tenantId: TenantId,
    id: string,
    data: EnregistrementLogementData,
  ): Promise<Logement | null>;
}

export interface LogementRepository {
  creer(data: CreerLogementData): Promise<Logement>;
  listerParTenant(tenantId: TenantId, zoneId?: string): Promise<Logement[]>;
  trouverParCode(tenantId: TenantId, code: string): Promise<Logement | null>;
  trouverParId(tenantId: TenantId, id: string): Promise<Logement | null>;
  mettreAJourGuide(
    tenantId: TenantId,
    id: string,
    data: GuideLogementData,
  ): Promise<Logement | null>;
  /** Enregistre une clé WiFi invité et son suivi (identifiant, expiration). */
  mettreAJourWifiInvite(
    tenantId: TenantId,
    id: string,
    data: WifiInviteLogementData,
  ): Promise<Logement | null>;
  /** Enregistre le SSID et la clé du réseau principal de la box. */
  mettreAJourWifiPrincipal(
    tenantId: TenantId,
    id: string,
    data: WifiPrincipalLogementData,
  ): Promise<Logement | null>;
  definirCopro(
    tenantId: TenantId,
    id: string,
    verifiee: boolean,
  ): Promise<Logement | null>;
  definirCutoff(
    tenantId: TenantId,
    id: string,
    jours: number,
  ): Promise<Logement | null>;
  definirBuffer(
    tenantId: TenantId,
    id: string,
    jours: number,
  ): Promise<Logement | null>;
  definirStrategiePrix(
    tenantId: TenantId,
    id: string,
    strategie: StrategiePrix,
  ): Promise<Logement | null>;
  changerStatut(
    tenantId: TenantId,
    id: string,
    statut: StatutLogement,
  ): Promise<Logement | null>;
  changerPublication(
    tenantId: TenantId,
    id: string,
    publication: PublicationLogement,
  ): Promise<Logement | null>;
}

/**
 * Politique de prolongation d'un logement (spec 008, T022 decies).
 *
 * Port séparé à dessein : l'écriture de cette préférence commerciale n'a rien
 * à voir avec le cycle de vie du logement, et imposer la méthode à toutes les
 * doublures de test existantes ne protégerait rien.
 */
export interface ProlongationLogementRepository {
  definirProlongation(
    tenantId: TenantId,
    id: string,
    data: { politique: string; remiseBp: number },
  ): Promise<Logement | null>;
}
