/**
 * Agent local de l'appartement — domaine pur.
 *
 * LCD est hébergé hors de l'appartement : la box opérateur et Home Assistant
 * ne sont joignables que depuis le LAN. L'agent local est donc le seul à
 * pouvoir exécuter les commandes ; il interroge LCD en sortant, par HTTPS
 * public ou par un tunnel WireGuard (choix par site). Ce module ne décrit que
 * les jetons, les types de commandes et la lecture défensive des résultats :
 * aucune dépendance SvelteKit, Drizzle ou HTTP.
 */
import { createHash, randomBytes } from "node:crypto";
import { ErreurMetier } from "./erreurs";
import { cleValide, ssidPrincipalValide } from "./wifi-invite";

/** Préfixe lisible ; le reste du jeton est le secret (32 octets aléatoires). */
export const PREFIXE_JETON_AGENT = "lcd_agent_";
export const LONGUEUR_JETON_AGENT_OCTETS = 32;

/** Chemins réseau acceptés pour l'agent, choisis par site. */
export const TRANSPORTS_AGENT = ["https", "wireguard"] as const;
export type TransportAgent = (typeof TRANSPORTS_AGENT)[number];

export function transportAgentValide(
  valeur: string,
): valeur is TransportAgent {
  return (TRANSPORTS_AGENT as readonly string[]).includes(valeur);
}

export interface JetonAgentGenere {
  /** Jeton en clair : affiché une seule fois, jamais persisté. */
  jeton: string;
  /** Préfixe non secret pour l'écran staff. */
  prefixe: string;
  /** SHA-256 hexadécimal, seul stocké en base. */
  hash: string;
}

export function hacherJetonAgent(jeton: string): string {
  return createHash("sha256").update(jeton, "utf8").digest("hex");
}

export function genererJetonAgent(): JetonAgentGenere {
  const secret = randomBytes(LONGUEUR_JETON_AGENT_OCTETS).toString("base64url");
  const jeton = `${PREFIXE_JETON_AGENT}${secret}`;
  return {
    jeton,
    prefixe: jeton.slice(0, PREFIXE_JETON_AGENT.length + 8),
    hash: hacherJetonAgent(jeton),
  };
}

/** Vrai si l'en-tête ressemble à un jeton d'agent (contrôle de forme seul). */
export function formeJetonAgentValide(jeton: string): boolean {
  return (
    jeton.startsWith(PREFIXE_JETON_AGENT) &&
    jeton.length > PREFIXE_JETON_AGENT.length + 20 &&
    jeton.length <= 200
  );
}

export const TYPES_COMMANDE_LOCALE = [
  "wifi_invite_creer",
  "wifi_principal_changer",
  "ha_lire",
  "ha_commander",
] as const;
export type TypeCommandeLocale = (typeof TYPES_COMMANDE_LOCALE)[number];

export const STATUTS_COMMANDE_LOCALE = [
  "en_attente",
  "en_cours",
  "reussie",
  "echec",
  "expiree",
] as const;
export type StatutCommandeLocale = (typeof STATUTS_COMMANDE_LOCALE)[number];

/** Bail d'exécution : au-delà, la commande est reprise par un autre agent. */
export const BAIL_COMMANDE_MS = 2 * 60_000;
/** Une commande non exécutée dans l'heure est périmée, jamais rejouée. */
export const VALIDITE_COMMANDE_MS = 60 * 60_000;
/**
 * Une commande HA vit une minute : une ouverture de porte ou un ordre de
 * clim ne doit jamais s'exécuter en retard. Passé ce délai, l'agent ne la
 * réclame plus et l'écran a déjà rendu « box injoignable ».
 */
export const VALIDITE_COMMANDE_HA_MS = 60_000;
/** Attente maximale d'une action interactive avant réponse « en cours ». */
export const ATTENTE_COMMANDE_MS = 20_000;
/** Nombre maximal de cibles HA dans une seule lecture. */
export const ENTITES_HA_MAX = 200;

export interface CommandeLocale {
  id: string;
  tenantId: string;
  siteId: string;
  logementId: string | null;
  type: TypeCommandeLocale;
  ref: string;
  payload: Record<string, unknown>;
  statut: StatutCommandeLocale;
  prisPar: string | null;
  verrouilleJusqua: string | null;
  resultat: Record<string, unknown> | null;
  erreur: string | null;
  tentatives: number;
  expireLe: string;
  appliqueLe: string | null;
  creeLe: string;
  majLe: string;
  termineLe: string | null;
}

export function statutCommandeValide(
  valeur: string,
): valeur is StatutCommandeLocale {
  return (STATUTS_COMMANDE_LOCALE as readonly string[]).includes(valeur);
}

export function statutTerminal(statut: StatutCommandeLocale): boolean {
  return statut === "reussie" || statut === "echec" || statut === "expiree";
}

/** Un agent ne réclame que ce qui est dû, avec un bail expiré repris. */
export function commandeReclamable(
  commande: Pick<CommandeLocale, "statut" | "verrouilleJusqua" | "expireLe">,
  maintenant = new Date(),
): boolean {
  if (commande.statut === "en_attente") {
    return new Date(commande.expireLe).getTime() > maintenant.getTime();
  }
  if (commande.statut !== "en_cours") return false;
  if (!commande.verrouilleJusqua) return true;
  return new Date(commande.verrouilleJusqua).getTime() <= maintenant.getTime();
}

export function nomAgentValide(nom: string): boolean {
  const valeur = nom.trim();
  return valeur.length >= 1 && valeur.length <= 80;
}

// ---------------------------------------------------------------------------
// Charges utiles et résultats échangés avec l'agent.
// ---------------------------------------------------------------------------

export interface PayloadWifiInvite {
  logementCode: string;
  depart: string;
  dureeHeures: number;
  libelle: string;
  ssidActuel: string | null;
  cleActuelle: string | null;
  expireActuelle: string | null;
  externalIdActuel: string | null;
  maxAppareils?: number;
}

export type ResultatWifiInvite =
  | {
      statut: "rotation";
      cle: string;
      ssid: string;
      expireLe: string;
      externalId: string;
    }
  | {
      statut: "conservee";
      cle: string;
      ssid: string;
      expireLe: string | null;
      externalId: string | null;
      motif: "encore_valable" | "box_indisponible";
    }
  | {
      statut: "repli_manuel";
      motif: "box_indisponible" | "configuration_incomplete";
    };

export interface PayloadWifiPrincipal {
  logementCode: string;
  ssid: string;
  cle: string;
  cleWifiPrincipale?: string;
}

export interface ResultatWifiPrincipal {
  ssid: string;
  cle: string;
}

function texte(valeur: unknown): string | null {
  return typeof valeur === "string" ? valeur : null;
}

function objet(valeur: unknown): Record<string, unknown> | null {
  return typeof valeur === "object" && valeur !== null && !Array.isArray(valeur)
    ? (valeur as Record<string, unknown>)
    : null;
}

/**
 * Lit un résultat de création de clé invité. Un agent compromis ou bogué ne
 * doit jamais pouvoir écrire un SSID vide ou une clé hors normes dans le
 * guide : tout champ incohérent invalide le résultat entier.
 */
export function lireResultatWifiInvite(
  valeur: unknown,
): ResultatWifiInvite | null {
  const data = objet(valeur);
  if (!data) return null;
  const statut = texte(data.statut);
  if (statut === "rotation") {
    const cle = texte(data.cle);
    const ssid = texte(data.ssid);
    const expireLe = texte(data.expireLe);
    const externalId = texte(data.externalId);
    if (
      !cle ||
      !cleValide(cle) ||
      !ssid ||
      !ssidPrincipalValide(ssid) ||
      !expireLe ||
      Number.isNaN(Date.parse(expireLe)) ||
      !externalId
    ) {
      return null;
    }
    return {
      statut,
      cle,
      ssid,
      expireLe: new Date(expireLe).toISOString(),
      externalId,
    };
  }
  if (statut === "conservee") {
    const cle = texte(data.cle);
    const ssid = texte(data.ssid);
    const motif = texte(data.motif);
    // Rien n'est écrit : une clé historique hors normes reste acceptée pour
    // l'affichage (le guide la portait déjà), contrairement à une rotation.
    if (
      !cle ||
      !ssid ||
      (motif !== "encore_valable" && motif !== "box_indisponible")
    ) {
      return null;
    }
    const expireLe = texte(data.expireLe);
    return {
      statut,
      cle,
      ssid,
      expireLe:
        expireLe && !Number.isNaN(Date.parse(expireLe))
          ? new Date(expireLe).toISOString()
          : null,
      externalId: texte(data.externalId),
      motif,
    };
  }
  if (statut === "repli_manuel") {
    const motif = texte(data.motif);
    if (motif !== "box_indisponible" && motif !== "configuration_incomplete") {
      return null;
    }
    return { statut, motif };
  }
  return null;
}

/** Lit le réseau principal appliqué ; refuse un SSID ou une clé invalide. */
export function lireResultatWifiPrincipal(
  valeur: unknown,
): ResultatWifiPrincipal | null {
  const data = objet(valeur);
  if (!data) return null;
  const ssid = texte(data.ssid);
  const cle = texte(data.cle);
  if (!ssid || !ssidPrincipalValide(ssid) || !cle || !cleValide(cle)) {
    return null;
  }
  return { ssid, cle };
}

/** Refuse tôt une charge utile de commande malformée. */
export function exigerPayloadWifiInvite(
  payload: Record<string, unknown>,
): PayloadWifiInvite {
  const logementCode = texte(payload.logementCode);
  const depart = texte(payload.depart);
  const libelle = texte(payload.libelle) ?? "";
  const dureeHeures = payload.dureeHeures;
  if (!logementCode || !depart || !/^\d{4}-\d{2}-\d{2}$/u.test(depart)) {
    throw new ErreurMetier(
      "COMMANDE_INVALIDE",
      "Charge utile Wi-Fi invité incomplète (logementCode, depart).",
    );
  }
  if (
    typeof dureeHeures !== "number" ||
    !Number.isFinite(dureeHeures) ||
    dureeHeures <= 0 ||
    dureeHeures > 90 * 24
  ) {
    throw new ErreurMetier(
      "COMMANDE_INVALIDE",
      "Durée de clé invité invalide.",
    );
  }
  return {
    logementCode,
    depart,
    dureeHeures,
    libelle,
    ssidActuel: texte(payload.ssidActuel),
    cleActuelle: texte(payload.cleActuelle),
    expireActuelle: texte(payload.expireActuelle),
    externalIdActuel: texte(payload.externalIdActuel),
    maxAppareils:
      typeof payload.maxAppareils === "number"
        ? payload.maxAppareils
        : undefined,
  };
}

// ---------------------------------------------------------------------------
// Home Assistant — lectures et commandes.
// ---------------------------------------------------------------------------

export interface PayloadHaLire {
  boxId: string;
  entites: string[];
}

export interface PayloadHaCommander {
  boxId: string;
  domaine: string;
  service: string;
  cible: string;
  valeur: unknown;
  attribut?: string;
  confirme: boolean;
}

/** Refuse une lecture HA sans box ou sans cible exploitable. */
export function exigerPayloadHaLire(
  payload: Record<string, unknown>,
): PayloadHaLire {
  const boxId = texte(payload.boxId);
  const entitesBrutes = payload.entites;
  if (!boxId) {
    throw new ErreurMetier(
      "COMMANDE_INVALIDE",
      "Lecture HA sans box (boxId).",
    );
  }
  if (!Array.isArray(entitesBrutes) || entitesBrutes.length === 0) {
    throw new ErreurMetier(
      "COMMANDE_INVALIDE",
      "Lecture HA sans cible (entites).",
    );
  }
  const entites = [
    ...new Set(
      entitesBrutes.filter(
        (valeur): valeur is string =>
          typeof valeur === "string" && valeur.trim().length > 0,
      ),
    ),
  ];
  if (entites.length === 0 || entites.length > ENTITES_HA_MAX) {
    throw new ErreurMetier(
      "COMMANDE_INVALIDE",
      "Cibles HA invalides ou trop nombreuses.",
    );
  }
  return { boxId, entites };
}

/** Refuse une commande HA incomplète avant de la confier à l'agent. */
export function exigerPayloadHaCommander(
  payload: Record<string, unknown>,
): PayloadHaCommander {
  const boxId = texte(payload.boxId);
  const domaine = texte(payload.domaine);
  const service = texte(payload.service);
  const cible = texte(payload.cible);
  if (!boxId || !domaine || !service || !cible) {
    throw new ErreurMetier(
      "COMMANDE_INVALIDE",
      "Commande HA incomplète (boxId, domaine, service, cible).",
    );
  }
  return {
    boxId,
    domaine,
    service,
    cible,
    valeur: payload.valeur,
    attribut: texte(payload.attribut) ?? undefined,
    confirme: payload.confirme === true,
  };
}

/**
 * Lit les états rendus par l'agent. L'agent ne peut pas inventer une forme
 * arbitraire : un objet `etats` est exigé, sinon la lecture vaut échec.
 */
export function lireResultatHaLire(
  valeur: unknown,
): Record<string, unknown> | null {
  const data = objet(valeur);
  if (!data) return null;
  return objet(data.etats);
}
