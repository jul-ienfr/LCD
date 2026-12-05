/**
 * Adapter Bouygues Telecom — Wi-Fi invité via l'API Bbox locale.
 *
 * API servie par la Bbox sur `https://mabbox.bytel.fr/api/v1/` (ou l'IP locale,
 * même chemin), documentée par la communauté Bbox et utilisée par les
 * clients `bbox-cli`, `pybbox`, `bboxapi-router` :
 *
 * 1. `PUT /login` (form `password`, `remember=1`) ouvre une session cookie ;
 * 2. `GET /device/token` rend un jeton court (`btoken`) pour les écritures ;
 * 3. `GET /wireless/guest` porte le SSID et la phrase secrète du réseau invité
 *    (`guest24` / `guest5`, mêmes identifiants sur les deux bandes) ;
 * 4. `PUT /wireless/guest` (form `passphrase`, ou `ssid`) les modifie ;
 * 5. `GET /wireless/guestenable` et `PUT /wireless/guestenable` (form
 *    `enable=0|1`) activent ou coupent le réseau invité.
 *
 * Pas d'expiration native : `expireLe` est suivi par LCD, et la révocation
 * coupe le réseau invité. Le SSID reste stable, la clé tourne par séjour.
 */
import type {
  CleInvite,
  ConfigBoxWifi,
  ReseauPrincipal,
  WifiInvitePort,
  WifiPrincipalPort,
} from "@/application/ports/wifi-invite";
import { ErreurMetier } from "@/domain/erreurs";
import { genererCleInvite } from "@/domain/wifi-invite";

export interface ConfigBouygues extends ConfigBoxWifi {
  /** Origine de la box ; défaut `https://mabbox.bytel.fr`. */
  baseUrl: string;
  fetchImpl?: typeof fetch;
  /** Horloge injectable (tests). */
  maintenant?: () => Date;
}

interface ReponseBbox {
  status?: number;
  message?: string;
  exception?: { code?: string; message?: string };
  [cle: string]: unknown;
}

export function creerWifiBouygues(
  config: ConfigBouygues,
): WifiInvitePort & WifiPrincipalPort {
  const fetchImpl = config.fetchImpl ?? fetch;
  const racine = config.baseUrl.replace(/\/+$/u, "");
  const api = `${racine}/api/v1`;

  const cookies = new Map<string, string>();
  let connecte = false;
  let btoken: string | null = null;
  let btokenExpire = 0;

  function enteteCookie(): string {
    return [...cookies.entries()]
      .map(([nom, valeur]) => `${nom}=${valeur}`)
      .join("; ");
  }

  function memoriserCookies(reponse: Response): void {
    const brut =
      typeof reponse.headers.getSetCookie === "function"
        ? reponse.headers.getSetCookie()
        : [reponse.headers.get("set-cookie") ?? ""].filter(Boolean);
    for (const ligne of brut) {
      const [paire] = ligne.split(";");
      const index = paire?.indexOf("=") ?? -1;
      if (paire && index > 0) {
        cookies.set(paire.slice(0, index).trim(), paire.slice(index + 1).trim());
      }
    }
  }

  async function requete(
    methode: string,
    chemin: string,
    options: {
      form?: Record<string, string>;
      btokenRequis?: boolean;
    } = {},
  ): Promise<ReponseBbox> {
    let url = `${api}${chemin}`;
    if (options.btokenRequis) {
      const jeton = await deviceToken();
      url += `${url.includes("?") ? "&" : "?"}btoken=${encodeURIComponent(jeton)}`;
    }
    const entetes: Record<string, string> = { accept: "application/json" };
    if (cookies.size > 0) entetes.cookie = enteteCookie();
    let corps: string | undefined;
    if (options.form) {
      entetes["content-type"] = "application/x-www-form-urlencoded";
      corps = new URLSearchParams(options.form).toString();
    }
    const reponse = await fetchImpl(url, {
      method: methode,
      headers: entetes,
      body: corps,
      signal: AbortSignal.timeout(10_000),
    });
    memoriserCookies(reponse);
    const texte = await reponse.text();
    let donnees: ReponseBbox = {};
    try {
      donnees = texte ? (JSON.parse(texte) as ReponseBbox) : {};
    } catch {
      donnees = {};
    }
    if (!reponse.ok) {
      const detail =
        donnees.exception?.message ??
        donnees.message ??
        `HTTP ${reponse.status}`;
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        `Bbox ${methode} ${chemin} (${reponse.status}) : ${detail}`,
      );
    }
    return donnees;
  }

  async function session(): Promise<void> {
    if (connecte) return;
    if (!config.adminPassword?.trim()) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "Mot de passe d’administration Bbox absent.",
      );
    }
    const form = { password: config.adminPassword, remember: "1" };
    try {
      await requete("PUT", "/login", { form });
    } catch (erreur) {
      // Certains firmwares Bbox refusent PUT sur /login (404/405/501) : on
      // tente POST une seule fois. On ne rejoue jamais un 401/429 : chaque
      // échec d'authentification prolonge le verrouillage de la box.
      const statut = Number(
        String((erreur as Error).message).match(/\((\d{3})\)/u)?.[1],
      );
      if (![404, 405, 501].includes(statut)) throw erreur;
      await requete("POST", "/login", { form });
    }
    connecte = true;
    btoken = null;
  }

  async function deviceToken(): Promise<string> {
    if (btoken && Date.now() < btokenExpire - 30_000) return btoken;
    await session();
    const donnees = await requete("GET", "/device/token");
    // Réponse observée : tableau `[{ device: { token, expires } }]`, parfois
    // objet direct selon le firmware. On accepte les deux formes.
    const premier = Array.isArray(donnees) ? donnees[0] : donnees;
    const device =
      premier && typeof premier === "object"
        ? ((premier as Record<string, unknown>).device ?? premier)
        : null;
    const jeton =
      device && typeof device === "object"
        ? (device as Record<string, unknown>).token
        : null;
    if (typeof jeton !== "string" || !jeton) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "La Bbox n’a pas rendu de jeton d’écriture.",
      );
    }
    const expire =
      device && typeof device === "object"
        ? (device as Record<string, unknown>).expires
        : null;
    const expireMs =
      typeof expire === "string" ? Date.parse(expire) : Number.NaN;
    btoken = jeton;
    btokenExpire = Number.isFinite(expireMs)
      ? expireMs
      : Date.now() + 5 * 60_000;
    return btoken;
  }

  function invité(donnees: ReponseBbox): {
    ssid: string | null;
    passphrase: string | null;
  } {
    const racineGuest =
      donnees.guest && typeof donnees.guest === "object"
        ? (donnees.guest as Record<string, unknown>)
        : donnees;
    for (const bande of ["guest24", "guest5"] as const) {
      const entree = racineGuest[bande];
      if (entree && typeof entree === "object") {
        const objet = entree as Record<string, unknown>;
        return {
          ssid: typeof objet.SSID === "string" ? objet.SSID : null,
          passphrase:
            typeof objet.passphrase === "string" ? objet.passphrase : null,
        };
      }
    }
    return { ssid: null, passphrase: null };
  }

  /** Extrait SSID/clé d'une réponse de bande (`/wireless/24`). */
  function bandePrincipale(donnees: ReponseBbox): {
    ssid: string | null;
    cle: string | null;
  } {
    const bande =
      donnees.wireless && typeof donnees.wireless === "object"
        ? (donnees.wireless as Record<string, unknown>)
        : donnees;
    const ssidBrut = bande.ssid;
    const ssid =
      typeof ssidBrut === "string"
        ? ssidBrut
        : ssidBrut && typeof ssidBrut === "object"
          ? ((ssidBrut as Record<string, unknown>).SSID as string | undefined) ??
            ((ssidBrut as Record<string, unknown>).ssid as string | undefined) ??
            null
          : null;
    const securite =
      bande.security && typeof bande.security === "object"
        ? (bande.security as Record<string, unknown>)
        : {};
    const cleBrute =
      securite.passphrase ?? securite.key ?? bande.wpaKey ?? bande.passphrase;
    return {
      ssid: ssid?.trim() || null,
      cle: typeof cleBrute === "string" && cleBrute.length > 0 ? cleBrute : null,
    };
  }

  async function lireBande(bande: string): Promise<ReseauPrincipal | null> {
    try {
      const donnees = await requete("GET", `/wireless/${bande}`);
      const valeurs = bandePrincipale(donnees);
      return valeurs.ssid ? { ssid: valeurs.ssid, cle: valeurs.cle } : null;
    } catch {
      return null;
    }
  }

  async function ecrireBande(
    bande: string,
    input: { ssid: string; cle: string },
  ): Promise<void> {
    await requete("PUT", `/wireless/${bande}`, {
      form: { ssid: input.ssid, wpaKey: input.cle },
      btokenRequis: true,
    });
  }

  return {
    nom: "Bbox",

    async estDisponible() {
      try {
        await session();
        // Le réseau invité n'existe pas sur tous les modèles/firmwares Bbox :
        // un 404 ici signifie « capacité absente », pas « box en panne ». On
        // rend false pour déclencher le repli manuel plutôt qu'une rotation
        // qui échouerait au moment de l'arrivée.
        await requete("GET", "/wireless/guest");
        return true;
      } catch {
        return false;
      }
    },

    async creerCle(input) {
      await session();
      const cle = genererCleInvite();
      await requete("PUT", "/wireless/guest", {
        form: { passphrase: cle },
        btokenRequis: true,
      });
      const ssid = config.ssidInvite?.trim();
      if (ssid) {
        await requete("PUT", "/wireless/guest", {
          form: { ssid },
          btokenRequis: true,
        });
      }
      await requete("PUT", "/wireless/guestenable", {
        form: { enable: "1" },
        btokenRequis: true,
      });
      const maintenant = config.maintenant?.() ?? new Date();
      const actuel = ssid ? null : invité(await requete("GET", "/wireless/guest"));
      return {
        externalId: "guest",
        cle,
        ssid: ssid ?? actuel?.ssid ?? "Bbox-Guest",
        expireLe: new Date(
          maintenant.getTime() + input.dureeHeures * 3_600_000,
        ).toISOString(),
      } satisfies CleInvite;
    },

    async revoquerCle() {
      await session();
      await requete("PUT", "/wireless/guestenable", {
        form: { enable: "0" },
        btokenRequis: true,
      });
    },

    async lireReseauPrincipal(): Promise<ReseauPrincipal | null> {
      await session();
      for (const bande of ["24", "5", "6"]) {
        const valeurs = await lireBande(bande);
        if (valeurs) return valeurs;
      }
      return null;
    },

    async changerReseauPrincipal(input: {
      ssid: string;
      cle: string;
    }): Promise<ReseauPrincipal> {
      await session();
      // La bande 2,4 GHz existe sur tous les modèles ; 5 et 6 GHz seulement
      // sur certains. On écrit celles qui répondent en lecture.
      await ecrireBande("24", input);
      for (const bande of ["5", "6"]) {
        if (await lireBande(bande)) await ecrireBande(bande, input);
      }
      return input;
    },
  };
}
