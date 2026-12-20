/**
 * Port du Wi-Fi invité de la box opérateur (Freebox, Livebox, SFR, Bbox).
 *
 * L'adapter vit dans `infrastructure/adapters/wifi-invite/` (un fichier par
 * opérateur). Le domaine `wifi-invite.ts` décide de ce qu'est une clé valide et
 * de la durée d'un séjour ; ce port ne fait que parler à la box.
 *
 * Le repli manuel est la règle : sans configuration (`WIFI_BOX_CONFIG`), ou
 * si la box ne répond pas, `estDisponible()` renvoie false et l'appelant
 * conserve la clé saisie dans `logements.wifi_ssid` / `wifi_password` — une
 * panne de box ne doit jamais bloquer l'arrivée d'un voyageur.
 */

export const OPERATEURS_WIFI = ["free", "orange", "sfr", "bouygues"] as const;
export type OperateurWifi = (typeof OPERATEURS_WIFI)[number];

export interface ConfigBoxWifi {
  operateur: OperateurWifi;
  /** Base locale de la box (ex. `http://mafreebox.freebox.fr`, `http://192.168.1.1`). */
  baseUrl: string;
  /**
   * App identifiant l'application auprès de la box, créé une fois à la main
   * puis stocké en configuration (jamais en base ni dans le dépôt).
   */
  appId?: string;
  /** Secret d'application (Freebox) ; absent pour la Livebox. */
  appToken?: string;
  /** Mot de passe de l'interface d'administration (Livebox, SFR, Bbox). */
  adminPassword?: string;
  /** Utilisateur de l'interface d'administration (Livebox/SFR, défaut `admin`). */
  adminUser?: string;
  /** Nom de réseau invité stable (défaut par logement, ex. `LCD-Guest-log1`). */
  ssidInvite?: string;
  /**
   * Clé Wi-Fi principale de la box (celle de l'étiquette). Sert de repli pour
   * les identifiants d'administration par défaut (Livebox : 8 premiers
   * caractères) quand `adminPassword` n'est pas fourni.
   */
  cleWifiPrincipale?: string;
}

/** Une clé invité créée sur la box pour un séjour. */
export interface CleInvite {
  /** Identifiant chez la box (opaque pour l'application). */
  externalId: string;
  /** Clé à recopier dans le QR code et le guide. */
  cle: string;
  /** Nom du réseau invité tel que diffusé. */
  ssid: string;
  /** Expiration posée sur la box (ISO), `null` si la box n'en gère pas. */
  expireLe: string | null;
}

export interface WifiInvitePort {
  /** Nom affiché de l'opérateur (ex. « Freebox »). */
  readonly nom: string;

  /**
   * Vrai si la box est configurée et joignable. Ne lève jamais : une panne se
   * traduit par un repli sur la clé persistée dans le logement.
   */
  estDisponible(): Promise<boolean>;

  /**
   * Crée une clé invité sur la box pour une durée donnée.
   * Lève une `ErreurMetier` propre en cas d'échec : l'appelant garde alors la
   * clé existante plutôt que de laisser un voyageur sans accès.
   */
  creerCle(input: {
    /** Durée de validité en heures ; 0 = sans expiration (box qui le permet). */
    dureeHeures: number;
    /** Nombre maximal d'appareils ; 0 = illimité si la box le permet. */
    maxAppareils?: number;
    /** Libellé lisible côté box (ex. référence réservation). */
    libelle: string;
  }): Promise<CleInvite>;

  /**
   * Révoque une clé. Idempotent : une clé déjà absente (404) ne lève pas.
   */
  revoquerCle(input: { externalId: string }): Promise<void>;
}

/** Le réseau principal de la box (propriétaire, jamais dans le guide). */
export interface ReseauPrincipal {
  /** SSID tel que diffusé par la box. */
  ssid: string;
  /** Clé actuelle si la box l'expose en lecture, `null` sinon. */
  cle: string | null;
}

/**
 * Capacité optionnelle : lire et changer le réseau principal de la box.
 * Freebox et Livebox l'implémentent ; SFR et Bbox peuvent l'ajouter ensuite
 * sans casser les adapters existants.
 */
export interface WifiPrincipalPort {
  /** Lit le réseau principal ; `null` si aucun BSS principal n'est trouvé. */
  lireReseauPrincipal(): Promise<ReseauPrincipal | null>;

  /**
   * Change le SSID et la clé du réseau principal, puis rend les valeurs
   * appliquées. Opération disruptive : les appareils du propriétaire devront
   * se reconnecter. Lève une `ErreurMetier` en cas d'échec.
   */
  changerReseauPrincipal(input: {
    ssid: string;
    cle: string;
  }): Promise<ReseauPrincipal>;
}

/** Vrai si l'adapter sait gérer le réseau principal (capacité optionnelle). */
export function aWifiPrincipal(
  port: WifiInvitePort,
): port is WifiInvitePort & WifiPrincipalPort {
  const candidat = port as Partial<WifiPrincipalPort>;
  return (
    typeof candidat.lireReseauPrincipal === "function" &&
    typeof candidat.changerReseauPrincipal === "function"
  );
}

/**
 * État du réseau invité, pour un diagnostic en lecture seule. Aucune clé en
 * clair : seul le fait qu'une clé soit définie est exposé.
 */
export interface ReseauInvite {
  actif: boolean;
  ssid: string | null;
  cleDefinie: boolean;
}

/** Capacité optionnelle : lire l'état invité sans rien modifier. */
export interface WifiInviteReadPort {
  lireReseauInvite(): Promise<ReseauInvite | null>;
}

/** Vrai si l'adapter expose l'état du réseau invité en lecture. */
export function aWifiInviteLecture(
  port: WifiInvitePort,
): port is WifiInvitePort & WifiInviteReadPort {
  return typeof (port as Partial<WifiInviteReadPort>).lireReseauInvite === "function";
}
