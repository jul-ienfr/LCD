/**
 * Port de la file de commandes de l'agent local (hébergement hors
 * appartement). L'implémentation Drizzle vit dans
 * `infrastructure/db/repositories/commandes-locales-repository.ts`.
 *
 * `trouverSiteParJetonHash` est volontairement hors contexte tenant : le jeton
 * est présenté avant que le tenant ne soit connu. La migration 0128 expose une
 * fonction SQL `SECURITY DEFINER` pour cette seule lecture.
 */
import type {
  CommandeLocale,
  StatutCommandeLocale,
  TransportAgent,
  TypeCommandeLocale,
} from "@/domain/agent-local";
import type { Site } from "@/domain/portes/porte";

export interface CreerCommandeLocaleData {
  tenantId: string;
  siteId: string;
  logementId?: string | null;
  type: TypeCommandeLocale;
  ref: string;
  payload: Record<string, unknown>;
  /** Durée de vie de la commande ; défaut 1 h. Les commandes HA : 60 s. */
  validiteMs?: number;
}

export interface ResultatCreationCommande {
  commande: CommandeLocale;
  /** `false` quand la référence existait déjà (rejeu idempotent). */
  creee: boolean;
}

export interface CommandesLocalesRepository {
  /**
   * Écrit la commande, ou retourne celle qui porte déjà la même référence sur
   * le site. Aucune commande terminale n'est rouverte : l'appelant décide.
   */
  creer(data: CreerCommandeLocaleData): Promise<ResultatCreationCommande>;

  /**
   * Réclame atomiquement jusqu'à `limite` commandes dues pour un site.
   * Met aussi de côté les commandes expirées. Le bail vaut `BAIL_COMMANDE_MS`.
   */
  prendre(
    tenantId: string,
    siteId: string,
    agent: string,
    limite: number,
  ): Promise<CommandeLocale[]>;

  trouver(
    tenantId: string,
    siteId: string,
    ref: string,
  ): Promise<CommandeLocale | null>;

  /** Commandes récentes d'un logement, pour l'écran staff. */
  listerPourLogement(
    tenantId: string,
    logementId: string,
    limite: number,
  ): Promise<CommandeLocale[]>;

  /** Termine une commande détenue par cet agent (idempotent). */
  terminer(
    tenantId: string,
    siteId: string,
    ref: string,
    agent: string,
    data: {
      statut: Extract<StatutCommandeLocale, "reussie" | "echec">;
      resultat: Record<string, unknown> | null;
      erreur: string | null;
    },
  ): Promise<CommandeLocale | null>;

  /** Marque l'effet métier écrit ; évite une double application. */
  marquerAppliquee(tenantId: string, commandeId: string): Promise<void>;

  /**
   * Annule une commande encore en attente (attente interactive expirée).
   * Une commande déjà réclamée ou terminée n'est pas touchée ; rend `true`
   * quand l'annulation a bien eu lieu.
   */
  expirer(tenantId: string, siteId: string, ref: string): Promise<boolean>;

  /** Résolution du site par empreinte du jeton, avant tout contexte tenant. */
  trouverSiteParJetonHash(hash: string): Promise<Site | null>;

  /** Trace le dernier contact et la version de l'agent. */
  marquerContactSite(
    tenantId: string,
    siteId: string,
    version: string | null,
  ): Promise<void>;

  /** Appairage / rotation du jeton (hash + préfixe non secret). */
  definirJetonAgent(
    tenantId: string,
    siteId: string,
    data: { hash: string | null; prefixe: string | null },
  ): Promise<void>;

  definirTransportAgent(
    tenantId: string,
    siteId: string,
    transport: TransportAgent,
  ): Promise<void>;
}
