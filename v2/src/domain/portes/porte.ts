/**
 * Domaine « portes » — spec 007.
 *
 * Types purs, sans dépendance à Drizzle, HTTP ou Home Assistant. Un intercom
 * est identifié par son `deviceApiId` (entier Ring), jamais par un entity_id :
 * l'intégration HA nomme ses entités d'après un nom d'appareil modifiable.
 */

export type KindIntercom = "audio" | "video";

export type TypePorte = "gache_immeuble" | "gache_logement" | "portail";

/**
 * Profil de garde d'une porte.
 *
 * `standard` | `strict` | `libre` expriment une intention. Ils sont
 * **indicatifs** tant que le garde-fou Home Assistant utilise des entités
 * globales (RING T101) : deux portes de profils différents partagent encore
 * le même cooldown. L'UI doit l'afficher comme tel.
 */
export type ProfilGarde = "standard" | "strict" | "libre";

/**
 * Vocabulaire fermé des motifs (data-model.md §6). Un motif inconnu venant de
 * HA devient `garde_refusee`, avec le texte d'origine en `payload.erreur`.
 */
export type MotifRefus =
  | "non_autorise"
  | "porte_inconnue"
  | "porte_inactive"
  | "box_injoignable"
  | "cooldown_active"
  | "garde_refusee"
  | "confirmation_requise";

export type IssueOuverture = "performed" | "refused" | "failed";

export type SourceOuverture = "manuel" | "automation";

export interface Site {
  id: string;
  tenantId: string;
  code: string;
  nom: string;
  boxId: string;
  baseUrl: string;
  runtime: "ha" | "moli";
  actif: boolean;
  /**
   * Agent local de l'appartement. Facultatif : les sites historiques n'en ont
   * pas, et l'absence signifie « pas d'agent appairé », jamais un agent muet.
   */
  agentTokenHash?: string | null;
  agentTokenPrefixe?: string | null;
  /** `https` (sortie publique) ou `wireguard` (tunnel du site). */
  agentTransport?: "https" | "wireguard";
  agentDernierContactLe?: string | null;
  agentVersion?: string | null;
}

export interface Intercom {
  id: string;
  tenantId: string;
  siteId: string;
  deviceApiId: number;
  kind: KindIntercom;
  libelle: string;
  actif: boolean;
}

export interface Porte {
  id: string;
  tenantId: string;
  siteId: string;
  /** NULL = porte sans Ring (Shelly Uni, Nuki Opener). */
  intercomId: string | null;
  code: string;
  type: TypePorte;
  /** Nom logique du script HA — jamais un entity_id. */
  scriptCible: string;
  guardProfile: ProfilGarde;
  actif: boolean;
}

/** Résultat de la résolution (logement, porte) : tout ce qu'il faut pour appeler la box. */
export interface PorteResolue {
  porte: Porte;
  site: Site;
  /** NULL quand la porte n'a pas d'intercom (FR-001, US6). */
  deviceApiId: number | null;
}

/** Entrée du service d'ouverture. */
export interface DemandeOuverture {
  tenantId: string;
  logementId: string;
  porteId: string;
  confirme: boolean;
  source: SourceOuverture;
  acteur: string;
}

export interface ResultatOuverture {
  outcome: IssueOuverture;
  /** Vide quand `outcome === "performed"`. */
  reason: MotifRefus | "";
  porteCode: string | null;
  logementCode: string | null;
  boxId: string | null;
  dureeMs: number;
}

/** Objet logique résolu côté box : `logX_ouvrir_<porte>`. */
export function objetLogique(logementCode: string, porteCode: string): string {
  return `${logementCode}_ouvrir_${porteCode}`;
}
