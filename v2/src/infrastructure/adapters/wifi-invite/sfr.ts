/**
 * Adapter SFR — Wi-Fi invité via l'API « neufbox » locale.
 *
 * L'API est servie en XML par la box sur `http://<box>/api/1.0/` :
 *
 * 1. `GET ?method=auth.getToken` rend `method="passwd"` et un jeton ;
 * 2. le hash est `HMAC-SHA256(jeton, SHA256_hex(login))` suivi du même calcul
 *    sur le mot de passe, concaténés (protocole neufbox, cf. sprat/neufbox-client) ;
 * 3. `GET ?method=auth.checkToken&token=…&hash=…` valide le jeton ;
 * 4. `POST ?method=guest.setSsid` / `guest.setWpakey` / `guest.enable`
 *    configurent le réseau invité, `guest.disable` le coupe.
 *
 * Portée : les box qui exposent encore l'API neufbox (NB4/NB6 et une partie
 * des NB6VAC). Les firmwares récents qui ne servent que des formulaires HTML
 * (cf. sfr-box-toolkit) ne répondent pas à `auth.getToken` : `estDisponible()`
 * rend alors false et l'application conserve la clé saisie à la main.
 *
 * L'API ne porte pas d'expiration de clé : `expireLe` est suivi par LCD, comme
 * pour la Livebox. Le SSID invité reste stable ; la clé tourne par séjour.
 */
import type {
  CleInvite,
  ConfigBoxWifi,
  WifiInvitePort,
} from "@/application/ports/wifi-invite";
import { ErreurMetier } from "@/domain/erreurs";
import { genererCleInvite } from "@/domain/wifi-invite";

export interface ConfigSfr extends ConfigBoxWifi {
  /** Base API ; par défaut `{baseUrl}/api/1.0`. */
  apiBase?: string;
  fetchImpl?: typeof fetch;
  /** Horloge injectable (tests). */
  maintenant?: () => Date;
}

async function sha256Hex(valeur: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(valeur),
  );
  return Array.from(new Uint8Array(digest))
    .map((octet) => octet.toString(16).padStart(2, "0"))
    .join("");
}

async function hmacSha256Hex(cle: string, message: string): Promise<string> {
  const cryptoCle = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(cle),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign(
    "HMAC",
    cryptoCle,
    new TextEncoder().encode(message),
  );
  return Array.from(new Uint8Array(signature))
    .map((octet) => octet.toString(16).padStart(2, "0"))
    .join("");
}

function attribut(xml: string, nom: string): string | null {
  const motif = new RegExp(`${nom}="([^"]*)"`, "u");
  return xml.match(motif)?.[1] ?? null;
}

function erreurXml(xml: string): string | null {
  const err = xml.match(/<err[^>]*code="([^"]*)"[^>]*msg="([^"]*)"/u);
  if (err) return `${err[1]} : ${err[2]}`;
  return null;
}

export function creerWifiSfr(config: ConfigSfr): WifiInvitePort {
  const fetchImpl = config.fetchImpl ?? fetch;
  const apiBase = (
    config.apiBase ?? `${config.baseUrl.replace(/\/+$/u, "")}/api/1.0`
  ).replace(/\/+$/u, "");
  const utilisateur = config.adminUser?.trim() || "admin";

  let jeton: string | null = null;

  async function appeler(
    methode: string,
    parametres: Record<string, string> = {},
    poster = false,
  ): Promise<string> {
    const url = new URL(`${apiBase}/`);
    url.searchParams.set("method", methode);
    const init: RequestInit = { signal: AbortSignal.timeout(10_000) };
    if (poster) {
      init.method = "POST";
      init.headers = { "content-type": "application/x-www-form-urlencoded" };
      // Le protocole neufbox porte le jeton en query, même en POST ; les
      // paramètres métier vont dans le corps.
      const corps = new URLSearchParams();
      for (const [cle, valeur] of Object.entries(parametres)) {
        if (cle === "token") url.searchParams.set(cle, valeur);
        else corps.set(cle, valeur);
      }
      init.body = corps.toString();
    } else {
      for (const [cle, valeur] of Object.entries(parametres)) {
        url.searchParams.set(cle, valeur);
      }
    }
    const reponse = await fetchImpl(url.toString(), init);
    const xml = await reponse.text();
    if (!reponse.ok || !/<rsp[^>]*stat="ok"/u.test(xml)) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        `SFR ${methode} (${reponse.status}) : ${erreurXml(xml) ?? "erreur API"}`,
      );
    }
    return xml;
  }

  async function session(): Promise<string> {
    if (jeton) return jeton;
    if (!config.adminPassword?.trim()) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "Mot de passe d’administration SFR absent.",
      );
    }
    const xml = await appeler("auth.getToken");
    const provisoire = attribut(xml, "token");
    if (!provisoire) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "La box SFR n’a pas rendu de jeton d’authentification.",
      );
    }
    if (attribut(xml, "method") !== "passwd") {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "Cette box SFR attend une authentification par bouton : impossible à automatiser.",
      );
    }
    const hash =
      (await hmacSha256Hex(provisoire, await sha256Hex(utilisateur))) +
      (await hmacSha256Hex(
        provisoire,
        await sha256Hex(config.adminPassword),
      ));
    const valide = await appeler("auth.checkToken", {
      token: provisoire,
      hash,
    });
    const confirme = attribut(valide, "token");
    if (!confirme) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "La box SFR a refusé les identifiants d’administration.",
      );
    }
    jeton = confirme;
    return jeton;
  }

  return {
    nom: "SFR Box",

    async estDisponible() {
      try {
        await session();
        return true;
      } catch {
        return false;
      }
    },

    async creerCle(input) {
      const courant = await session();
      const ssid = config.ssidInvite?.trim();
      if (ssid) {
        await appeler("guest.setSsid", { token: courant, ssid }, true);
      }
      const cle = genererCleInvite();
      await appeler(
        "guest.setWpakey",
        { token: courant, wpakey: cle },
        true,
      );
      await appeler("guest.enable", { token: courant }, true);
      const maintenant = config.maintenant?.() ?? new Date();
      return {
        externalId: "guest",
        cle,
        ssid: ssid ?? "SFR_GUEST",
        expireLe: new Date(
          maintenant.getTime() + input.dureeHeures * 3_600_000,
        ).toISOString(),
      } satisfies CleInvite;
    },

    async revoquerCle() {
      const courant = await session();
      await appeler("guest.disable", { token: courant }, true);
    },
  };
}
