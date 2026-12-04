/**
 * Adapter Livebox (Orange) — Wi-Fi invité via le JSON-RPC « sah » local.
 *
 * La Livebox parle JSON-RPC sur `http://<box>/ws` :
 * - login : `sah.Device.Information.createContext` (utilisateur/mot de passe
 *   de l'interface d'administration) → `contextID` ;
 * - invité : `NMC.Guest.get` / `NMC.Guest.set { Enable }` ;
 * - clé : écriture `NeMo.Intf.lan.setWLANConfig` sur l'interface
 *   `vap*guest*` (le nom exact dépend du modèle, découvert par `getMIBs`).
 *
 * Contrairement à la Freebox, la Livebox n'a pas d'API « clé temporaire » :
 * l'expiration est suivie côté LCD (champ `expireLe`), et la rotation consiste
 * à changer la clé du réseau invité. Le SSID, lui, reste stable et se règle
 * une fois dans l'interface de la box (le port ne le modifie pas).
 *
 * On n'utilise pas `liveboxapi` (MIT) ici : le module tourne dans le runtime
 * SvelteKit/Node du projet, et quelques appels suffisent. La bibliothèque
 * reste la référence de lecture si un firmware change.
 */
import type {
  CleInvite,
  ConfigBoxWifi,
  ReseauPrincipal,
  WifiInvitePort,
  WifiPrincipalPort,
} from "@/application/ports/wifi-invite";
import { ErreurMetier } from "@/domain/erreurs";
import {
  genererCleInvite,
  motDePasseAdminParDefaut,
} from "@/domain/wifi-invite";

export interface ConfigLivebox extends ConfigBoxWifi {
  fetchImpl?: typeof fetch;
  maintenant?: () => Date;
}

interface ReponseSah<T> {
  status?: number;
  data?: T;
  errors?: { description?: string }[];
}

const SERVICES_GUEST = [
  "vap2g0guest",
  "vap5g0guest",
  "vap2g0guest0",
  "vap5g0guest0",
] as const;

/** Interfaces principales connues, si le bridge LAN ne les énumère pas. */
const SERVICES_PRINCIPAL = ["vap2g0", "vap5g0"] as const;

interface VapLivebox {
  SSID?: string;
  Security?: { KeyPassPhrase?: string; ModeEnabled?: string };
}

export function creerWifiLivebox(
  config: ConfigLivebox,
): WifiInvitePort & WifiPrincipalPort {
  const fetchImpl = config.fetchImpl ?? fetch;
  const racine = config.baseUrl.replace(/\/+$/u, "");
  const utilisateur = config.adminUser?.trim() || "admin";

  let contexte: string | null = null;

  async function rpc<T>(
    service: string,
    methode: string,
    parametres: Record<string, unknown> = {},
    contextId?: string,
  ): Promise<T> {
    const entetes: Record<string, string> = {
      "Content-Type": "application/json",
    };
    if (contextId) entetes["X-Context"] = contextId;
    const reponse = await fetchImpl(`${racine}/ws`, {
      method: "POST",
      headers: entetes,
      body: JSON.stringify({ service, method: methode, parameters: parametres }),
      signal: AbortSignal.timeout(10_000),
    });
    const texte = await reponse.text();
    let donnees: ReponseSah<T> = {};
    try {
      donnees = JSON.parse(texte) as ReponseSah<T>;
    } catch {
      donnees = {};
    }
    if (!reponse.ok || (donnees.status !== undefined && donnees.status !== 0)) {
      const detail =
        donnees.errors?.map((e) => e.description).filter(Boolean).join(" ; ") ||
        `HTTP ${reponse.status}`;
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        `Livebox ${service}.${methode} : ${detail}`,
      );
    }
    return donnees.data as T;
  }

  async function session(): Promise<string> {
    if (contexte) return contexte;
    // Identifiant d'administration : celui fourni, sinon le mot de passe
    // d'usine dérivé de la clé Wi-Fi d'étiquette (8 premiers caractères).
    const motDePasse =
      config.adminPassword?.trim() ||
      (config.cleWifiPrincipale
        ? motDePasseAdminParDefaut(config.cleWifiPrincipale)
        : "");
    if (!motDePasse) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "Mot de passe d’administration Livebox absent.",
      );
    }
    const resultat = await rpc<{ contextID?: string }>(
      "sah.Device.Information",
      "createContext",
      {
        applicationName: "so_sdkut",
        username: utilisateur,
        password: motDePasse,
      },
    );
    if (!resultat?.contextID) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "La Livebox a refusé les identifiants d’administration.",
      );
    }
    contexte = resultat.contextID;
    return contexte;
  }

  /** Trouve l'interface invitée réellement utilisée par ce modèle. */
  async function interfaceInvitee(contextId: string): Promise<string> {
    try {
      const mibs = await rpc<{
        wlanvap?: Record<string, unknown>;
      }>("NeMo.Intf.guest", "getMIBs", { mibs: "wlanvap" }, contextId);
      const premier = Object.keys(mibs.wlanvap ?? {})[0];
      if (premier) return premier;
    } catch {
      // Modèle sans bridge « guest » : on retombe sur les noms connus.
    }
    for (const nom of SERVICES_GUEST) {
      try {
        await rpc("NeMo.Intf." + nom, "getMIBs", { mibs: "wlanvap" }, contextId);
        return nom;
      } catch {
        // Interface absente sur ce firmware : on essaie la suivante.
      }
    }
    throw new ErreurMetier(
      "WIFI_BOX_INDISPONIBLE",
      "Aucune interface Wi-Fi invité trouvée sur cette Livebox.",
    );
  }

  async function poserCle(contextId: string, cle: string): Promise<void> {
    const interfaceNom = await interfaceInvitee(contextId);
    // La doc de liveboxapi le confirme : l'écriture part du bridge LAN
    // (`NeMo.Intf.lan`), même pour une interface invitée.
    await rpc(
      "NeMo.Intf.lan",
      "setWLANConfig",
      {
        mibs: {
          wlanvap: {
            [interfaceNom]: {
              Security: {
                ModeEnabled: "WPA2-WPA3-Personal",
                KeyPassPhrase: cle,
              },
            },
          },
        },
      },
      contextId,
    );
  }

  /** Interfaces du réseau principal (celles qui ne sont pas « guest »). */
  async function interfacesPrincipales(
    contextId: string,
  ): Promise<Record<string, VapLivebox>> {
    const mibs = await rpc<{ wlanvap?: Record<string, VapLivebox> }>(
      "NeMo.Intf.lan",
      "getMIBs",
      { mibs: "wlanvap" },
      contextId,
    );
    const principales = Object.fromEntries(
      Object.entries(mibs.wlanvap ?? {}).filter(
        ([nom]) => !nom.toLowerCase().includes("guest"),
      ),
    );
    if (Object.keys(principales).length > 0) return principales;
    for (const nom of SERVICES_PRINCIPAL) {
      try {
        const lu = await rpc<{ wlanvap?: Record<string, VapLivebox> }>(
          "NeMo.Intf." + nom,
          "getMIBs",
          { mibs: "wlanvap" },
          contextId,
        );
        if (Object.keys(lu.wlanvap ?? {}).length > 0) {
          return lu.wlanvap ?? {};
        }
      } catch {
        // Interface absente : on essaie la suivante.
      }
    }
    return {};
  }

  async function principale(
    contextId: string,
  ): Promise<{ nom: string; vap: VapLivebox } | null> {
    const interfaces = await interfacesPrincipales(contextId);
    const [nom, vap] = Object.entries(interfaces)[0] ?? [];
    return nom && vap ? { nom, vap } : null;
  }

  return {
    nom: "Livebox",

    async estDisponible() {
      try {
        const contextId = await session();
        // Livebox 3 à 7 partagent le même sysbus, mais le service invité n'est
        // pas exposé par tous les firmwares : on le sonde avant d'annoncer la
        // box disponible pour une rotation.
        await rpc("NMC.Guest", "get", {}, contextId);
        return true;
      } catch {
        return false;
      }
    },

    async creerCle(input) {
      const contextId = await session();
      if (!config.ssidInvite?.trim()) {
        throw new ErreurMetier(
          "WIFI_BOX_INDISPONIBLE",
          "SSID invité non configuré pour cette Livebox.",
        );
      }
      const cle = genererCleInvite();
      await poserCle(contextId, cle);
      await rpc("NMC.Guest", "set", { Enable: true }, contextId);
      const maintenant = config.maintenant?.() ?? new Date();
      return {
        externalId: "guest",
        cle,
        ssid: config.ssidInvite,
        expireLe: new Date(
          maintenant.getTime() + input.dureeHeures * 3_600_000,
        ).toISOString(),
      } satisfies CleInvite;
    },

    async revoquerCle() {
      // La Livebox ne révoque pas une clé : on coupe le réseau invité.
      const contextId = await session();
      await rpc("NMC.Guest", "set", { Enable: false }, contextId);
    },

    async lireReseauPrincipal(): Promise<ReseauPrincipal | null> {
      const contextId = await session();
      const trouve = await principale(contextId);
      const ssid = trouve?.vap.SSID?.trim() ?? "";
      if (!trouve || !ssid) return null;
      return {
        ssid,
        cle: trouve.vap.Security?.KeyPassPhrase ?? null,
      };
    },

    async changerReseauPrincipal(input: {
      ssid: string;
      cle: string;
    }): Promise<ReseauPrincipal> {
      const contextId = await session();
      const trouve = await principale(contextId);
      if (!trouve) {
        throw new ErreurMetier(
          "WIFI_BOX_INDISPONIBLE",
          "Aucune interface Wi-Fi principale trouvée sur cette Livebox.",
        );
      }
      // Même remarque que pour l'invité : l'écriture part du bridge LAN et
      // porte le SSID avec la sécurité, sinon la box peut renommer le réseau.
      await rpc(
        "NeMo.Intf.lan",
        "setWLANConfig",
        {
          mibs: {
            wlanvap: {
              [trouve.nom]: {
                SSID: input.ssid,
                Security: {
                  ModeEnabled: "WPA2-WPA3-Personal",
                  KeyPassPhrase: input.cle,
                },
              },
            },
          },
        },
        contextId,
      );
      return { ssid: input.ssid, cle: input.cle };
    },
  };
}
