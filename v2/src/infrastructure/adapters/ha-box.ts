/**
 * Passerelle Home Assistant (spec 008, T016) — implémentation du port `PortHa`.
 *
 * Deux appels seulement, et aucun `entity_id` ne traverse :
 *
 *   GET  /api/lcd/etat?cibles=clim_salon,hall   → { clim_salon: 22, hall: "on" }
 *   POST /api/lcd/commander                     → { ok: true }
 *
 * La traduction « nom logique → entité réelle » vit dans l'intégration LCD,
 * sur la box (`capacites.yaml`). C'est l'invariant du projet : un `entity_id`
 * HA n'apparaît jamais dans v2 (SC-004 / SC-009).
 *
 * Repli (FR-020) : si l'intégration n'expose pas `/api/lcd/commander` (404),
 * on appelle le script `script.commander_lcd` par l'API REST de HA. Même
 * garde, autre chemin : une intégration absente ne doit pas rendre aveugle un
 * Home Assistant qui fonctionne.
 */

import type { PortHa } from "@/application/services/commander-ha";
import { fetchAvecReessais } from "./http-retry";

export interface BoxHaConfig {
  baseUrl: string;
  /** Jeton de service de l'intégration LCD. */
  token?: string;
}

export type BoxesHaConfig = Record<string, BoxHaConfig>;

const TAILLE_MAX = 100_000;
/** Script de repli, fourni par la box. Doit être un script gardé. */
export const SCRIPT_REPLI = "commander_lcd";

function parserConfig(valeur?: string): BoxesHaConfig {
  if (!valeur?.trim()) {
    throw new Error("Contrôle HA non configuré : renseignez BOX_RUNTIME_CONFIG.");
  }
  let config: unknown;
  try {
    config = JSON.parse(valeur);
  } catch {
    throw new Error("BOX_RUNTIME_CONFIG n'est pas un JSON valide.");
  }
  if (typeof config !== "object" || config === null) {
    throw new Error("BOX_RUNTIME_CONFIG doit être un objet.");
  }
  return config as BoxesHaConfig;
}

function configBox(config: BoxesHaConfig, boxId: string): BoxHaConfig {
  const box = config[boxId];
  if (!box?.baseUrl) {
    throw new Error(`Box inconnue ou sans baseUrl : ${boxId}.`);
  }
  const url = new URL(box.baseUrl);
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    throw new Error("BOX_RUNTIME_CONFIG : baseUrl doit être HTTP(S).");
  }
  return box;
}

function entetes(box: BoxHaConfig): HeadersInit {
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...(box.token ? { Authorization: `Bearer ${box.token}` } : {}),
  };
}

async function lireJson(reponse: Response): Promise<Record<string, unknown>> {
  const texte = await reponse.text();
  if (texte.length > TAILLE_MAX) return {};
  try {
    const valeur = JSON.parse(texte) as unknown;
    return typeof valeur === "object" && valeur !== null
      ? (valeur as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/** Un 404 signale que l'intégration n'expose pas encore la route : repli. */
class RouteAbsente extends Error {}

export function creerPortHa(valeurConfig?: string): PortHa {
  let config: BoxesHaConfig | null = null;

  function charger(): BoxesHaConfig {
    config ??= parserConfig(valeurConfig);
    return config;
  }

  async function lire(
    boxId: string,
    entites: readonly string[],
  ): Promise<Record<string, unknown>> {
    if (entites.length === 0) return {};
    const box = configBox(charger(), boxId);
    const url = new URL("/api/lcd/etat", box.baseUrl);
    url.searchParams.set("cibles", entites.join(","));

    // Lecture d'état : sans effet de bord, donc rejouable.
    const reponse = await fetchAvecReessais(
      url,
      { headers: entetes(box) },
      { timeoutMs: 5_000, delaiBaseMs: 300, delaiMaxMs: 3_000 },
    );
    if (!reponse.ok) return {};
    return lireJson(reponse);
  }

  async function commanderParScript(
    box: BoxHaConfig,
    cible: string,
    valeur: unknown,
  ): Promise<void> {
    const url = new URL(`/api/services/script/${SCRIPT_REPLI}`, box.baseUrl);
    const reponse = await fetchAvecReessais(
      url,
      {
        method: "POST",
        headers: entetes(box),
        body: JSON.stringify({ cible, valeur }),
      },
      // Écriture : une seule tentative réseau. Un timeout peut cacher une
      // exécution réussie, et un script de porte n'a pas d'idempotence.
      { timeoutMs: 10_000, rejouerErreurReseau: false },
    );
    if (!reponse.ok) {
      throw new Error(`Repli script refusé : HTTP ${reponse.status} sur ${cible}.`);
    }
  }

  return {
    lire,

    async commander({ boxId, domaine, service, cible, valeur, attribut, confirme }) {
      const box = configBox(charger(), boxId);
      const url = new URL("/api/lcd/commander", box.baseUrl);
      // `confirme` part TEL QUEL : la box l'exige pour `ouvrir_porte`, et ne
      // pas le transmettre ferait refuser toute ouverture sans que rien ne
      // l'explique côté LCD.
      const corps = {
        capacite: `${domaine}.${service}`,
        cible,
        valeur,
        attribut,
        confirme: confirme === true,
      };

      try {
        const reponse = await fetchAvecReessais(
          url,
          { method: "POST", headers: entetes(box), body: JSON.stringify(corps) },
          { timeoutMs: 10_000, rejouerErreurReseau: false },
        );
        if (reponse.ok) return;
        // 404 = la route n'existe pas encore : c'est le seul cas où le repli
        // s'applique. Un 403 ou un 500 est un vrai refus, on ne contourne pas.
        if (reponse.status === 404) {
          throw new RouteAbsente("route absente");
        }
        throw new Error(`Commande HA refusée : HTTP ${reponse.status} sur ${cible}.`);
      } catch (erreur) {
        if (!(erreur instanceof RouteAbsente)) throw erreur;
      }

      await commanderParScript(box, cible, valeur);
    },
  };
}
