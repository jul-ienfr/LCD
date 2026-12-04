/**
 * Adapter Freebox — Wi-Fi invité via l'API Freebox OS.
 *
 * L'API est locale (`http://mafreebox.freebox.fr/api/v8/`), officielle et
 * documentée : pas de dépendance à `freebox-api` (GPL-3.0), on parle
 * directement au protocole, ce qui évite toute question de licence si LCD est
 * distribué. Le protocole d'authentification est celui de Freebox OS :
 *
 * 1. `GET /api/v8/login/` rend un `challenge` ;
 * 2. `HMAC-SHA1(app_token, challenge)` fournit le mot de passe de session ;
 * 3. `POST /api/v8/login/session/` rend un `session_token` (header
 *    `X-Fbx-App-Auth`) ;
 * 4. `POST /api/v8/wifi/custom_key/` crée une clé invité avec `duration`,
 *    `maxUseCount` et `accessType: net_only` (Internet seul, pas le LAN) ;
 * 5. `DELETE /api/v8/wifi/custom_key/{id}` la révoque.
 *
 * La config est injectable pour les tests : aucun réseau réel n'est touché.
 */
import type {
  CleInvite,
  ConfigBoxWifi,
  ReseauPrincipal,
  WifiInvitePort,
  WifiPrincipalPort,
} from "@/application/ports/wifi-invite";
import { ErreurMetier } from "@/domain/erreurs";

export interface ConfigFreebox extends ConfigBoxWifi {
  /** Force une base API (ex. `http://box/api/v4`) ; sinon détection. */
  apiBase?: string;
  /**
   * Force la version majeure de l'API (ex. `"8"`, `"4"`). Par défaut la box
   * est interrogée sur `/api_version`, puis v8 et v4 sont essayées.
   */
  apiVersion?: string;
  fetchImpl?: typeof fetch;
  /** Horloge injectable (tests). */
  maintenant?: () => Date;
}

interface ReponseFreebox<T> {
  success?: boolean;
  result?: T;
  error_code?: string;
  msg?: string;
}

/** BSS Freebox : le SSID et la clé vivent dans `config`. */
interface BssFreebox {
  id?: string;
  config?: {
    ssid?: string;
    key?: string;
    [cle: string]: unknown;
  };
  [cle: string]: unknown;
}

async function hmacSha1Hex(cle: string, message: string): Promise<string> {
  // WebCrypto est disponible sous Node 18+ et dans le runtime SvelteKit.
  const enc = new TextEncoder();
  const cryptoCle = await crypto.subtle.importKey(
    "raw",
    enc.encode(cle),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    cryptoCle,
    enc.encode(message),
  );
  return Array.from(new Uint8Array(signature))
    .map((octet) => octet.toString(16).padStart(2, "0"))
    .join("");
}

export function creerWifiFreebox(
  config: ConfigFreebox,
): WifiInvitePort & WifiPrincipalPort {
  const fetchImpl = config.fetchImpl ?? fetch;
  const racine = config.baseUrl.replace(/\/+$/u, "");
  let apiBase = (config.apiBase ?? `${racine}/api/v8`).replace(/\/+$/u, "");

  /**
   * Les box Free exposent des versions d'API différentes (`/api_version`) :
   * une box historique peut rester en v4 quand une récente sert v8. On
   * interroge `/api_version`, puis on retombe sur v8 puis v4 si l'endpoint
   * n'existe pas (très vieux firmware ou réponse filtrée).
   */
  async function basesCandidates(): Promise<string[]> {
    if (config.apiBase) return [apiBase];
    const versions: string[] = [];
    if (config.apiVersion) versions.push(`v${config.apiVersion}`);
    else {
      try {
        const reponse = await fetchImpl(`${racine}/api_version`, {
          signal: AbortSignal.timeout(5_000),
        });
        const texte = await reponse.text();
        const version = texte.match(/"api_version"\s*:\s*"(\d+)/u)?.[1];
        if (version) versions.push(`v${version}`);
      } catch {
        // Endpoint absent ou box muette : on essaie les versions connues.
      }
    }
    versions.push("v8", "v4");
    return [...new Set(versions)].map((version) => `${racine}/api/${version}`);
  }

  async function appeler<T>(
    chemin: string,
    init: RequestInit = {},
    jeton?: string,
  ): Promise<T> {
    const entetes: Record<string, string> = {
      Accept: "application/json",
      ...(init.body ? { "Content-Type": "application/json" } : {}),
      ...(jeton ? { "X-Fbx-App-Auth": jeton } : {}),
    };
    const reponse = await fetchImpl(`${apiBase}/${chemin}`, {
      ...init,
      headers: entetes,
      signal: AbortSignal.timeout(10_000),
    });
    const texte = await reponse.text();
    let donnees: ReponseFreebox<T> = {};
    try {
      donnees = JSON.parse(texte) as ReponseFreebox<T>;
    } catch {
      donnees = {};
    }
    if (!reponse.ok || donnees.success === false) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        `Freebox (${reponse.status}) : ${donnees.msg ?? donnees.error_code ?? "erreur API"}`,
      );
    }
    return donnees.result as T;
  }

  let jetonSession: string | null = null;

  async function session(): Promise<string> {
    if (jetonSession) return jetonSession;
    if (!config.appId?.trim() || !config.appToken?.trim()) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "App Freebox non configurée (appId/appToken absents).",
      );
    }
    let derniere: unknown = null;
    for (const base of await basesCandidates()) {
      apiBase = base;
      try {
        const login = await appeler<{ challenge: string }>("login/");
        const motDePasse = await hmacSha1Hex(config.appToken, login.challenge);
        const resultat = await appeler<{ session_token: string }>(
          "login/session/",
          {
            method: "POST",
            body: JSON.stringify({
              app_id: config.appId,
              password: motDePasse,
            }),
          },
        );
        jetonSession = resultat.session_token;
        return jetonSession;
      } catch (erreur) {
        derniere = erreur;
      }
    }
    throw derniere instanceof ErreurMetier
      ? derniere
      : new ErreurMetier(
          "WIFI_BOX_INDISPONIBLE",
          "Aucune version d’API Freebox n’a répondu.",
        );
  }

  /**
   * BSS du réseau principal. Le SSID invité est exclu quand il est configuré ;
   * les autres BSS (2,4/5/6 GHz) partagent le même réseau et doivent tous
   * recevoir la même clé.
   */
  async function bssPrincipaux(jeton: string): Promise<BssFreebox[]> {
    const liste = await appeler<BssFreebox[] | null>("wifi/bss/", {}, jeton);
    const tous = Array.isArray(liste) ? liste : [];
    const ssidInvite = config.ssidInvite?.trim();
    if (ssidInvite) {
      // Le SSID invité est connu : on ne touche jamais son BSS. S'il ne reste
      // aucun BSS principal, la liste vide fera échouer le changement plutôt
      // que de modifier le réseau invité par erreur.
      return tous.filter(
        (b) => b.config?.ssid && b.config.ssid !== ssidInvite,
      );
    }
    return tous.filter((b) => Boolean(b.config?.ssid));
  }

  return {
    nom: "Freebox",

    async estDisponible() {
      try {
        await session();
        return true;
      } catch {
        return false;
      }
    },

    async creerCle(input) {
      const jeton = await session();
      if (!config.ssidInvite?.trim()) {
        throw new ErreurMetier(
          "WIFI_BOX_INDISPONIBLE",
          "SSID invité non configuré pour cette Freebox.",
        );
      }
      const maintenant = config.maintenant?.() ?? new Date();
      // `duration` est en secondes dans l'API Freebox OS.
      const dureeSecondes = Math.max(1, Math.round(input.dureeHeures * 3_600));
      const resultat = await appeler<{
        id?: number;
        key?: string;
      } | null>(
        "wifi/custom_key/",
        {
          method: "POST",
          body: JSON.stringify({
            params: {
              accessType: "net_only",
              description: input.libelle,
              duration: dureeSecondes,
              maxUseCount: input.maxAppareils ?? 0,
              key: "",
            },
          }),
        },
        jeton,
      );
      if (!resultat?.key || resultat.id === undefined) {
        throw new ErreurMetier(
          "WIFI_BOX_INDISPONIBLE",
          "La Freebox n’a pas renvoyé de clé invité.",
        );
      }
      return {
        externalId: String(resultat.id),
        cle: resultat.key,
        ssid: config.ssidInvite,
        expireLe: new Date(
          maintenant.getTime() + dureeSecondes * 1_000,
        ).toISOString(),
      } satisfies CleInvite;
    },

    async revoquerCle(input) {
      const jeton = await session();
      try {
        await appeler(
          `wifi/custom_key/${encodeURIComponent(input.externalId)}`,
          { method: "DELETE" },
          jeton,
        );
      } catch (erreur) {
        // 404 = clé déjà absente : idempotent, on ne lève pas.
        if (
          erreur instanceof ErreurMetier &&
          erreur.message.includes("(404)")
        ) {
          return;
        }
        throw erreur;
      }
    },

    async lireReseauPrincipal(): Promise<ReseauPrincipal | null> {
      const jeton = await session();
      const [premier] = await bssPrincipaux(jeton);
      const ssid = premier?.config?.ssid?.trim() ?? "";
      if (!premier || !ssid) return null;
      return {
        ssid,
        cle:
          typeof premier.config?.key === "string" ? premier.config.key : null,
      };
    },

    async changerReseauPrincipal(input: {
      ssid: string;
      cle: string;
    }): Promise<ReseauPrincipal> {
      const jeton = await session();
      const bss = (await bssPrincipaux(jeton)).filter((b) => Boolean(b.id));
      if (bss.length === 0) {
        throw new ErreurMetier(
          "WIFI_BOX_INDISPONIBLE",
          "Aucun BSS principal trouvé sur cette Freebox.",
        );
      }
      for (const courant of bss) {
        // On renvoie l'objet BSS complet avec le `config` modifié : l'API
        // Freebox OS attend la même structure que celle rendue par le GET.
        // À confirmer sur firmware réel (aucune box disponible en test).
        await appeler(
          `wifi/bss/${encodeURIComponent(String(courant.id))}`,
          {
            method: "PUT",
            body: JSON.stringify({
              ...courant,
              config: {
                ...courant.config,
                ssid: input.ssid,
                key: input.cle,
              },
            }),
          },
          jeton,
        );
      }
      return { ssid: input.ssid, cle: input.cle };
    },
  };
}
