/**
 * Port de persistance des sites, intercoms, portes et autorisations — spec 007.
 *
 * Les implémentations vivent dans `infrastructure/db` ; les tests utilisent un
 * dépôt mémoire. Le domaine ne connaît que ces types.
 */

import type {
  Intercom,
  KindIntercom,
  Porte,
  PorteResolue,
  ProfilGarde,
  Site,
  TypePorte,
} from "@/domain/portes/porte";

export interface CreerSiteData {
  tenantId: string;
  code: string;
  nom: string;
  boxId: string;
  baseUrl: string;
  runtime?: "ha" | "moli";
  jetonRef?: string | null;
}

export interface CreerIntercomData {
  tenantId: string;
  siteId: string;
  deviceApiId: number;
  kind: KindIntercom;
  libelle: string;
  compteRingRef?: string | null;
}

export interface CreerPorteData {
  tenantId: string;
  siteId: string;
  intercomId?: string | null;
  code: string;
  type: TypePorte;
  scriptCible: string;
  guardProfile?: ProfilGarde;
}

/** Une porte telle qu'elle apparaît dans l'inventaire d'un tenant. */
export interface PorteInventaire {
  porte: Porte;
  site: Site;
  deviceApiId: number | null;
  logements: string[];
}

/** Résultat d'une création : conflit explicite plutôt qu'exception opaque. */
export type ResultatCreation<T> =
  | { ok: true; valeur: T }
  | { ok: false; erreur: "code_deja_pris" | "device_deja_pris" | "site_inconnu" };

export interface PortesRepository {
  // --- Sites ---
  creerSite(data: CreerSiteData): Promise<ResultatCreation<Site>>;
  listerSites(tenantId: string): Promise<Site[]>;
  trouverSiteParBox(tenantId: string, boxId: string): Promise<Site | null>;
  trouverSiteParCode(tenantId: string, code: string): Promise<Site | null>;

  // --- Intercoms ---
  creerIntercom(data: CreerIntercomData): Promise<ResultatCreation<Intercom>>;
  listerIntercoms(tenantId: string, siteId: string): Promise<Intercom[]>;

  // --- Portes ---
  creerPorte(data: CreerPorteData): Promise<ResultatCreation<Porte>>;
  listerPortes(tenantId: string): Promise<Porte[]>;

  /**
   * La requête unique qui sert FR-006, FR-008 et l'isolation tenant :
   * zéro ligne = refus `non_autorise` avant tout appel réseau.
   *
   * `tenantId` vient de la session ; la requête joint le logement ET la porte
   * sur ce tenant, donc un identifiant d'un autre tenant ne peut pas résoudre.
   */
  resoudre(
    tenantId: string,
    logementId: string,
    porteId: string,
  ): Promise<PorteResolue | null>;

  /** Portes autorisées pour un logement, avec le code du logement. */
  listerPourLogement(
    tenantId: string,
    logementId: string,
  ): Promise<Array<{ porte: Porte; site: Site; deviceApiId: number | null }>>;

  /** Inventaire complet, filtré par tenant. */
  listerInventaire(tenantId: string): Promise<PorteInventaire[]>;

  /** Remplacement total des associations d'une porte. */
  associer(
    tenantId: string,
    porteId: string,
    logementIds: string[],
  ): Promise<{ ok: true; logements: string[] } | { ok: false; erreur: "hors_tenant" | "porte_inconnue" }>;

  /** Code d'un logement, pour l'objet logique `logX_ouvrir_<porte>`. */
  codeLogement(tenantId: string, logementId: string): Promise<string | null>;

  /** Porte d'un tenant par identifiant, sans passer par l'inventaire complet. */
  trouverPorte(tenantId: string, porteId: string): Promise<Porte | null>;

  /** Site d'un tenant par identifiant. */
  trouverSite(tenantId: string, siteId: string): Promise<Site | null>;
}
