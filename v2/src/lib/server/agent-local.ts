/**
 * Agent local de l'appartement — service serveur.
 *
 * Trois rôles :
 *  1. authentifier un agent par son jeton de site (Bearer) ;
 *  2. enfiler une commande Wi-Fi et attendre brièvement son résultat ;
 *  3. appliquer le résultat dans LCD (clé du guide, réseau principal, audit).
 *
 * Le résultat est appliqué ici et non dans la route pour que l'action
 * interactive et le retour différé de l'agent passent par le même chemin.
 * L'application est idempotente : réécrire la même clé n'a aucun effet de
 * bord, et `applique_le` évite de rejouer un audit déjà écrit.
 */
import { timingSafeEqual } from "node:crypto";
import type { CommandesLocalesRepository } from "@/application/ports/commandes-locales";
import {
  ATTENTE_COMMANDE_MS,
  VALIDITE_COMMANDE_HA_MS,
  exigerPayloadWifiInvite,
  formeJetonAgentValide,
  hacherJetonAgent,
  lireResultatWifiInvite,
  lireResultatWifiPrincipal,
  type CommandeLocale,
  type PayloadHaCommander,
  type PayloadHaLire,
  type PayloadWifiInvite,
  type PayloadWifiPrincipal,
  type ResultatWifiInvite,
  type ResultatWifiPrincipal,
} from "@/domain/agent-local";
import { ErreurMetier } from "@/domain/erreurs";
import type { Site } from "@/domain/portes/porte";
import { DrizzleCommandesLocalesRepository } from "@/infrastructure/db/repositories/commandes-locales-repository";
import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";
import { withTenant } from "@/infrastructure/db/client";
import { auditLogs } from "@/infrastructure/db/schema";
import { env } from "@/lib/env";
import { creerRateLimiter } from "@/lib/server/rate-limit";

const limiteur = creerRateLimiter({ max: 240, fenetreMs: 60_000 });

export interface AgentAuthentifie {
  site: Site;
}

export type ResultatAuthAgent =
  | { ok: true; agent: AgentAuthentifie }
  | { ok: false; reponse: Response };

function erreurJson(
  statut: number,
  code: string,
  message: string,
): Response {
  return new Response(JSON.stringify({ ok: false, erreur: { code, message } }), {
    status: statut,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

function bearer(entete: string | null): string | null {
  if (!entete) return null;
  const correspondance = /^Bearer\s+(.+)$/iu.exec(entete.trim());
  return correspondance?.[1]?.trim() || null;
}

/**
 * Authentifie l'agent : jeton de forme valide, empreinte connue, site actif.
 * Aucune information n'est renvoyée sur la raison exacte d'un refus.
 */
export async function authentifierAgent(
  request: Request,
  options: {
    repo?: CommandesLocalesRepository;
    limiteur?: { autoriser(cle: string): boolean };
  } = {},
): Promise<ResultatAuthAgent> {
  const jeton = bearer(request.headers.get("authorization"));
  if (!jeton || !formeJetonAgentValide(jeton)) {
    return {
      ok: false,
      reponse: erreurJson(
        401,
        "AGENT_NON_AUTHENTIFIE",
        "Jeton d'agent absent ou invalide.",
      ),
    };
  }

  const hash = hacherJetonAgent(jeton);
  const limite = options.limiteur ?? limiteur;
  if (!limite.autoriser(hash)) {
    return {
      ok: false,
      reponse: erreurJson(
        429,
        "TROP_DE_REQUETES",
        "Trop d'appels ; réessayez dans une minute.",
      ),
    };
  }

  const repo = options.repo ?? new DrizzleCommandesLocalesRepository();
  const site = await repo.trouverSiteParJetonHash(hash);
  if (!site || !site.actif) {
    return {
      ok: false,
      reponse: erreurJson(401, "AGENT_NON_AUTHENTIFIE", "Jeton inconnu."),
    };
  }

  // Comparaison à temps constant de l'empreinte, même si la recherche SQL a
  // déjà fait le tri : ceinture et bretelles sur un secret porteur.
  if (
    !site.agentTokenHash ||
    site.agentTokenHash.length !== hash.length ||
    !timingSafeEqual(Buffer.from(site.agentTokenHash), Buffer.from(hash))
  ) {
    return {
      ok: false,
      reponse: erreurJson(401, "AGENT_NON_AUTHENTIFIE", "Jeton inconnu."),
    };
  }

  await repo.marquerContactSite(site.tenantId, site.id, null);
  return { ok: true, agent: { site } };
}

/** En-têtes JSON communs aux réponses agent. */
export function jsonAgent(
  corps: unknown,
  statut = 200,
): Response {
  return new Response(JSON.stringify(corps), {
    status: statut,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "cache-control": "no-store",
    },
  });
}

// ---------------------------------------------------------------------------
// Enfilement et attente.
// ---------------------------------------------------------------------------

export interface EnfilementCommande {
  commande: CommandeLocale;
  /** Vrai si une commande identique existait déjà (rejeu du formulaire). */
  dejaEnfilee: boolean;
}

export async function enfilerRotationWifi(input: {
  tenantId: string;
  siteId: string;
  logementId: string;
  payload: PayloadWifiInvite;
  ref: string;
  acteur: string;
  repo?: CommandesLocalesRepository;
}): Promise<EnfilementCommande> {
  const repo = input.repo ?? new DrizzleCommandesLocalesRepository();
  const resultat = await repo.creer({
    tenantId: input.tenantId,
    siteId: input.siteId,
    logementId: input.logementId,
    type: "wifi_invite_creer",
    ref: input.ref,
    payload: { ...input.payload, acteur: input.acteur },
  });
  return {
    commande: resultat.commande,
    dejaEnfilee: !resultat.creee,
  };
}

export async function enfilerChangementPrincipal(input: {
  tenantId: string;
  siteId: string;
  logementId: string;
  payload: PayloadWifiPrincipal;
  ref: string;
  acteur: string;
  repo?: CommandesLocalesRepository;
}): Promise<EnfilementCommande> {
  const repo = input.repo ?? new DrizzleCommandesLocalesRepository();
  const resultat = await repo.creer({
    tenantId: input.tenantId,
    siteId: input.siteId,
    logementId: input.logementId,
    type: "wifi_principal_changer",
    ref: input.ref,
    payload: { ...input.payload, acteur: input.acteur },
  });
  return {
    commande: resultat.commande,
    dejaEnfilee: !resultat.creee,
  };
}

/**
 * Lecture d'états Home Assistant mise en file. La validité courte (60 s)
 * protège des lectures périmées ; `logementId` sert seulement à l'écran.
 */
export async function enfilerLectureHa(input: {
  tenantId: string;
  siteId: string;
  logementId: string | null;
  payload: PayloadHaLire;
  ref: string;
  acteur: string;
  repo?: CommandesLocalesRepository;
}): Promise<EnfilementCommande> {
  const repo = input.repo ?? new DrizzleCommandesLocalesRepository();
  const resultat = await repo.creer({
    tenantId: input.tenantId,
    siteId: input.siteId,
    logementId: input.logementId,
    type: "ha_lire",
    ref: input.ref,
    payload: { ...input.payload, acteur: input.acteur },
    validiteMs: VALIDITE_COMMANDE_HA_MS,
  });
  return {
    commande: resultat.commande,
    dejaEnfilee: !resultat.creee,
  };
}

/** Commande Home Assistant mise en file, à durée courte. */
export async function enfilerCommandeHa(input: {
  tenantId: string;
  siteId: string;
  logementId: string | null;
  payload: PayloadHaCommander;
  ref: string;
  acteur: string;
  repo?: CommandesLocalesRepository;
}): Promise<EnfilementCommande> {
  const repo = input.repo ?? new DrizzleCommandesLocalesRepository();
  const resultat = await repo.creer({
    tenantId: input.tenantId,
    siteId: input.siteId,
    logementId: input.logementId,
    type: "ha_commander",
    ref: input.ref,
    payload: { ...input.payload, acteur: input.acteur },
    validiteMs: VALIDITE_COMMANDE_HA_MS,
  });
  return {
    commande: resultat.commande,
    dejaEnfilee: !resultat.creee,
  };
}

/**
 * Attend la fin d'une commande, sans bloquer indéfiniment : l'agent peut être
 * hors ligne, la route rend alors « en cours » et l'écran se rafraîchit.
 */
export async function attendreCommande(
  tenantId: string,
  siteId: string,
  ref: string,
  options: {
    timeoutMs?: number;
    intervalleMs?: number;
    repo?: CommandesLocalesRepository;
    attendre?: (ms: number) => Promise<void>;
  } = {},
): Promise<CommandeLocale | null> {
  const repo = options.repo ?? new DrizzleCommandesLocalesRepository();
  const limite =
    Date.now() +
    (options.timeoutMs ?? env.AGENT_ATTENTE_MS ?? ATTENTE_COMMANDE_MS);
  const intervalle = options.intervalleMs ?? 500;
  const dormir =
    options.attendre ??
    ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  for (;;) {
    const commande = await repo.trouver(tenantId, siteId, ref);
    if (!commande) return null;
    if (commande.statut !== "en_attente" && commande.statut !== "en_cours") {
      return commande;
    }
    if (Date.now() >= limite) return commande;
    await dormir(intervalle);
  }
}

// ---------------------------------------------------------------------------
// Application du résultat.
// ---------------------------------------------------------------------------

function commandeWifiInviteReussie(
  commande: CommandeLocale,
): ResultatWifiInvite {
  const resultat = lireResultatWifiInvite(commande.resultat);
  if (!resultat) {
    throw new ErreurMetier(
      "COMMANDE_INVALIDE",
      "Résultat Wi-Fi invité illisible ou hors normes.",
    );
  }
  return resultat;
}

function commandeWifiPrincipalReussie(
  commande: CommandeLocale,
): ResultatWifiPrincipal {
  const resultat = lireResultatWifiPrincipal(commande.resultat);
  if (!resultat) {
    throw new ErreurMetier(
      "COMMANDE_INVALIDE",
      "Résultat Wi-Fi principal illisible ou hors normes.",
    );
  }
  return resultat;
}

/**
 * Applique l'effet d'une commande terminale. Retourne `true` quand un effet
 * a été écrit, `false` quand il n'y avait rien à faire (déjà appliqué, échec
 * ou repli). Lève sur un résultat réussi mais invalide : mieux vaut une
 * erreur visible qu'une clé fausse dans le guide.
 */
export async function appliquerCommandeLocale(
  commande: CommandeLocale,
  options: { repo?: CommandesLocalesRepository } = {},
): Promise<boolean> {
  const repo = options.repo ?? new DrizzleCommandesLocalesRepository();
  if (commande.appliqueLe) return false;
  if (commande.statut !== "reussie") {
    await repo.marquerAppliquee(commande.tenantId, commande.id);
    return false;
  }

  const logements = new DrizzleLogementRepository();
  const acteur = String(commande.payload.acteur ?? `agent:${commande.siteId}`);
  const logementId = commande.logementId;
  const exigerLogement = (): string => {
    if (!logementId) {
      throw new ErreurMetier(
        "COMMANDE_INVALIDE",
        "Commande Wi-Fi sans logement cible.",
      );
    }
    return logementId;
  };

  if (commande.type === "wifi_invite_creer") {
    const resultat = commandeWifiInviteReussie(commande);
    if (resultat.statut !== "rotation") {
      await repo.marquerAppliquee(commande.tenantId, commande.id);
      return false;
    }
    await logements.mettreAJourWifiInvite(
      commande.tenantId,
      exigerLogement(),
      {
        ssid: resultat.ssid,
        cle: resultat.cle,
        externalId: resultat.externalId,
        expireLe: new Date(resultat.expireLe),
      },
    );
    await withTenant(commande.tenantId, (tx) =>
      tx.insert(auditLogs).values({
        tenantId: commande.tenantId,
        qui: acteur,
        action: "logement.wifi_rotation",
        cible: exigerLogement(),
        ref: commande.ref,
        // Jamais la clé en clair dans le journal.
        payload: {
          externalId: resultat.externalId,
          expireLe: resultat.expireLe,
          source: "agent_local",
        },
      }),
    );
    await repo.marquerAppliquee(commande.tenantId, commande.id);
    return true;
  }

  if (commande.type === "wifi_principal_changer") {
    const resultat = commandeWifiPrincipalReussie(commande);
    await logements.mettreAJourWifiPrincipal(
      commande.tenantId,
      exigerLogement(),
      { ssid: resultat.ssid, password: resultat.cle },
    );
    await withTenant(commande.tenantId, (tx) =>
      tx.insert(auditLogs).values({
        tenantId: commande.tenantId,
        qui: acteur,
        action: "logement.wifi_principal",
        cible: exigerLogement(),
        ref: commande.ref,
        payload: { surBox: true, source: "agent_local" },
      }),
    );
    await repo.marquerAppliquee(commande.tenantId, commande.id);
    return true;
  }

  await repo.marquerAppliquee(commande.tenantId, commande.id);
  return false;
}

/** Vrai si ce site passe par l'agent local (jeton appairé et site actif). */
export function siteAvecAgent(
  site: Site | null | undefined,
): site is Site {
  return Boolean(site?.actif && site.agentTokenHash);
}

/** Charge utile complète d'une rotation, avec repli de l'acteur. */
export function payloadRotation(
  logement: {
    code: string;
    wifiSsid?: string | null;
    wifiPassword?: string | null;
    wifiInviteExpireLe?: Date | null;
    wifiInviteExternalId?: string | null;
  },
  input: {
    depart: string;
    dureeHeures: number;
    libelle: string;
    maxAppareils?: number;
  },
): PayloadWifiInvite {
  return exigerPayloadWifiInvite({
    logementCode: logement.code,
    depart: input.depart,
    dureeHeures: input.dureeHeures,
    libelle: input.libelle,
    ssidActuel: logement.wifiSsid ?? null,
    cleActuelle: logement.wifiPassword ?? null,
    expireActuelle: logement.wifiInviteExpireLe?.toISOString() ?? null,
    externalIdActuel: logement.wifiInviteExternalId ?? null,
    maxAppareils: input.maxAppareils,
  });
}
