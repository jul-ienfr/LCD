/**
 * Adapter SFR — trois variantes de firmware, détectées ou forcées.
 *
 * 1. **neufbox** (NB4/NB6 ADSL, une partie des NB6VAC) : API XML locale
 *    `http://<box>/api/1.0/` — `auth.getToken`, `auth.checkToken`, puis
 *    `guest.setSsid` / `guest.setWpakey` / `guest.enable` / `guest.disable`.
 *    Le hash est `HMAC-SHA256(jeton, SHA256_hex(login))` concaténé au même
 *    calcul sur le mot de passe (protocole sprat/neufbox-client).
 * 2. **NB6VAC** (SFR Box 7 fibre, firmwares récents) : pas d'API JSON, que des
 *    formulaires HTML. Authentification par challenge (`POST /login`
 *    `action=challenge`, puis `method=passwd` avec le même hash), puis
 *    soumission des formulaires `/wifi/config`
 *    (`form_access_point_config`, champs `guest_*`) et `/wifi/security`
 *    (`form_wlan_guest_encryption`, champ `wlan_guest_wpakey`).
 *    Protocole issu de Charles-HL/sfr-box-toolkit (lecture du HTML/JS servi
 *    par la box, aucun binaire désassemblé).
 * 3. **fgw** (SFR Box 8 Fibre GR140IG, interface Angular « Fiber Gateway ») :
 *    login Digest `HMAC-SHA256` sur nonce, puis API JSON
 *    `fwmngt.cmd?request=wifi-settings` (lecture) et `PUT` du même chemin
 *    (écriture), avec `guestNetwork` porté par le 2,4 GHz.
 *    Protocole relevé sur la box réelle et recoupé avec le write-up public
 *    Reykjavictor/sfr-box-8-fibre-gr140ig-writeup.
 *
 * `variante: "auto"` (défaut) essaie neufbox, puis NB6VAC, puis FGW.
 * Aucune variante n'a d'expiration native : `expireLe` est suivi par LCD, et
 * la révocation coupe le réseau invité.
 */
import type {
  CleInvite,
  ConfigBoxWifi,
  ReseauInvite,
  ReseauPrincipal,
  WifiInvitePort,
  WifiInviteReadPort,
  WifiPrincipalPort,
} from "@/application/ports/wifi-invite";
import { ErreurMetier } from "@/domain/erreurs";
import { genererCleInvite } from "@/domain/wifi-invite";

export type VarianteSfr = "auto" | "neufbox" | "nb6vac" | "fgw";

export interface ConfigSfr extends ConfigBoxWifi {
  /** Base API neufbox ; par défaut `{baseUrl}/api/1.0`. */
  apiBase?: string;
  /** Force la variante ; `auto` détecte (défaut). */
  variante?: VarianteSfr;
  /**
   * Autorise le changement du réseau principal sur FGW. Désactivé par défaut :
   * si l'uplink de la box est Wi-Fi, ce changement peut couper tout Internet,
   * y compris le RJ45 derrière le routeur. À n'activer qu'en connaissance de
   * cause, avec un plan de retour.
   */
  autoriserReseauPrincipal?: boolean;
  fetchImpl?: typeof fetch;
  /** Horloge injectable (tests). */
  maintenant?: () => Date;
}

/**
 * Blocage local après un échec de connexion FGW : la box bloque elle-même
 * pendant 10 minutes après quelques essais. Réessayer depuis LCD ne ferait
 * qu'aggraver le verrouillage ; on attend donc sans rejouer le mot de passe.
 */
const echecsFgw = new Map<string, number>();
const BLOCAGE_ECHEC_FGW_MS = 10 * 60_000;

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

async function hashNeufbox(
  jeton: string,
  login: string,
  motDePasse: string,
): Promise<string> {
  return (
    (await hmacSha256Hex(jeton, await sha256Hex(login))) +
    (await hmacSha256Hex(jeton, await sha256Hex(motDePasse)))
  );
}

function attribut(xml: string, nom: string): string | null {
  const motif = new RegExp(`${nom}="([^"]*)"`, "u");
  return xml.match(motif)?.[1] ?? null;
}

function erreurXml(xml: string): string | null {
  const err = xml.match(/<err[^>]*code="([^"]*)"[^>]*msg="([^"]*)"/u);
  return err ? `${err[1]} : ${err[2]}` : null;
}

interface Formulaire {
  action: string;
  methode: string;
  champs: Record<string, string>;
  cases: Set<string>;
  boutons: Record<string, string>;
}

function valeurAttribut(balise: string, nom: string): string | null {
  const motif = new RegExp(`${nom}\\s*=\\s*"([^"]*)"`, "iu");
  return balise.match(motif)?.[1] ?? null;
}

/** Extrait un formulaire par son `id`, tel que le navigateur l'enverrait. */
export function extraireFormulaire(
  html: string,
  id: string,
): Formulaire | null {
  const formulaires = html.matchAll(/<form\b([^>]*)>([\s\S]*?)<\/form>/giu);
  for (const [, attributs, corps] of formulaires) {
    if (valeurAttribut(attributs!, "id") !== id) continue;
    const champs: Record<string, string> = {};
    const cases = new Set<string>();
    for (const [balise] of corps!.matchAll(/<input\b[^>]*>/giu)) {
      const nom = valeurAttribut(balise, "name");
      if (!nom) continue;
      const type = (valeurAttribut(balise, "type") ?? "text").toLowerCase();
      const valeur = valeurAttribut(balise, "value") ?? "";
      if (type === "checkbox" || type === "radio") {
        if (attributBool(balise, "checked")) {
          champs[nom] = type === "checkbox" ? valeur || "on" : valeur;
          cases.add(nom);
        }
      } else if (type !== "submit" && type !== "button" && type !== "image") {
        champs[nom] = valeur;
      }
    }
    for (const [balise] of corps!.matchAll(/<button\b[^>]*>/giu)) {
      // Les boutons sont collectés à part : seul celui cliqué est envoyé.
      void balise;
    }
    const boutons: Record<string, string> = {};
    for (const [balise] of corps!.matchAll(/<input\b[^>]*>/giu)) {
      const type = (valeurAttribut(balise, "type") ?? "").toLowerCase();
      const nom = valeurAttribut(balise, "name");
      if (nom && (type === "submit" || type === "image")) {
        boutons[nom] = valeurAttribut(balise, "value") ?? "";
      }
    }
    for (const [balise] of corps!.matchAll(/<button\b[^>]*>/giu)) {
      const nom = valeurAttribut(balise, "name");
      if (nom) boutons[nom] = valeurAttribut(balise, "value") ?? "";
    }
    for (const [, attributsSelect, contenu] of corps!.matchAll(
      /<select\b([^>]*)>([\s\S]*?)<\/select>/giu,
    )) {
      const nom = valeurAttribut(attributsSelect!, "name");
      if (!nom) continue;
      const options = [...contenu!.matchAll(/<option\b[^>]*>/giu)].map(
        ([balise]) => balise,
      );
      const choisie =
        options.find((balise) => attributBool(balise, "selected")) ??
        options[0];
      if (choisie) champs[nom] = valeurAttribut(choisie, "value") ?? "";
    }
    for (const [, attributsZone, contenu] of corps!.matchAll(
      /<textarea\b([^>]*)>([\s\S]*?)<\/textarea>/giu,
    )) {
      const nom = valeurAttribut(attributsZone!, "name");
      if (nom) champs[nom] = contenu ?? "";
    }
    return {
      action: valeurAttribut(attributs!, "action") ?? "",
      methode: (valeurAttribut(attributs!, "method") ?? "get").toLowerCase(),
      champs,
      cases,
      boutons,
    };
  }
  return null;
}

function attributBool(balise: string, nom: string): boolean {
  return new RegExp(`\\b${nom}(\\s|=|>|/)`, "iu").test(balise);
}

export function creerWifiSfr(
  config: ConfigSfr,
): WifiInvitePort & WifiPrincipalPort & WifiInviteReadPort {
  const fetchImpl = config.fetchImpl ?? fetch;
  const racine = config.baseUrl.replace(/\/+$/u, "");
  const apiBase = (
    config.apiBase ?? `${racine}/api/1.0`
  ).replace(/\/+$/u, "");
  const utilisateur = config.adminUser?.trim() || "admin";
  const motDePasse = config.adminPassword?.trim() ?? "";

  let varianteActive: "neufbox" | "nb6vac" | "fgw" | null =
    config.variante && config.variante !== "auto" ? config.variante : null;

  // --- Variante neufbox (XML) -------------------------------------------
  let jeton: string | null = null;

  async function appelerXml(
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
        `SFR neufbox ${methode} (${reponse.status}) : ${erreurXml(xml) ?? "erreur API"}`,
      );
    }
    return xml;
  }

  async function sessionNeufbox(): Promise<string> {
    if (jeton) return jeton;
    if (!motDePasse) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "Mot de passe d’administration SFR absent.",
      );
    }
    const xml = await appelerXml("auth.getToken");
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
    const hash = await hashNeufbox(provisoire, utilisateur, motDePasse);
    const valide = await appelerXml("auth.checkToken", {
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

  // --- Variante NB6VAC (formulaires HTML) -------------------------------
  const cookies = new Map<string, string>();
  let webConnecte = false;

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

  async function requeteWeb(
    chemin: string,
    init: RequestInit = {},
  ): Promise<Response> {
    const entetes: Record<string, string> = {
      ...(init.headers as Record<string, string> | undefined),
    };
    if (cookies.size > 0) entetes.cookie = enteteCookie();
    const reponse = await fetchImpl(`${racine}${chemin}`, {
      ...init,
      headers: entetes,
      signal: AbortSignal.timeout(10_000),
    });
    memoriserCookies(reponse);
    return reponse;
  }

  async function sessionWeb(): Promise<void> {
    if (webConnecte) return;
    if (!motDePasse) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "Mot de passe d’administration SFR absent.",
      );
    }
    const pageRef = "/maintenance/admin";
    const challenge = await requeteWeb("/login", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        "x-requested-with": "XMLHttpRequest",
        accept: "application/xml, text/xml, */*; q=0.01",
        referer: `${racine}/login?page_ref=${pageRef}`,
      },
      body: new URLSearchParams({ action: "challenge" }).toString(),
    });
    const xml = await challenge.text();
    const zsid = xml.match(/<challenge>([a-f0-9]+)<\/challenge>/iu)?.[1];
    if (!zsid) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "La box SFR (NB6VAC) n’a pas rendu de challenge de connexion.",
      );
    }
    const hash = await hashNeufbox(zsid, utilisateur, motDePasse);
    const connexion = await requeteWeb("/login", {
      method: "POST",
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        referer: `${racine}/login?page_ref=${pageRef}`,
      },
      body: new URLSearchParams({
        method: "passwd",
        page_ref: pageRef,
        zsid,
        hash,
        login: "",
        password: "",
      }).toString(),
    });
    if (connexion.url.includes("/login")) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "La box SFR (NB6VAC) a refusé les identifiants d’administration.",
      );
    }
    webConnecte = true;
  }

  async function soumettreFormulaire(
    chemin: string,
    idFormulaire: string,
    surcharges: Record<string, string>,
    bouton: string,
  ): Promise<void> {
    const page = await requeteWeb(chemin);
    const formulaire = extraireFormulaire(await page.text(), idFormulaire);
    if (!formulaire) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        `Formulaire ${idFormulaire} absent de ${chemin} : le firmware SFR a peut-être changé.`,
      );
    }
    const champs: Record<string, string> = { ...formulaire.champs };
    for (const [nom, valeur] of Object.entries(surcharges)) {
      if (formulaire.cases.has(nom) && (valeur === "off" || valeur === "")) {
        delete champs[nom];
      } else {
        champs[nom] = valeur;
      }
    }
    if (!(bouton in formulaire.boutons)) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        `Bouton ${bouton} absent du formulaire ${idFormulaire}.`,
      );
    }
    champs[bouton] = formulaire.boutons[bouton] ?? "";
    const cible = new URL(formulaire.action || chemin, `${racine}/`).toString();
    const reponse = await fetchImpl(cible, {
      method: (formulaire.methode || "post").toUpperCase(),
      headers: {
        "content-type": "application/x-www-form-urlencoded",
        referer: `${racine}${chemin}`,
        ...(cookies.size > 0 ? { cookie: enteteCookie() } : {}),
      },
      body: new URLSearchParams(champs).toString(),
      signal: AbortSignal.timeout(10_000),
    });
    memoriserCookies(reponse);
    if (!reponse.ok || reponse.url.includes("/login")) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        `La box SFR a refusé le formulaire ${idFormulaire} (${reponse.status}).`,
      );
    }
  }

  async function sessionWebPrete(): Promise<void> {
    await sessionWeb();
  }

  // --- Variante FGW (Box 8 Fibre, API JSON) ------------------------------
  //
  // Login : `GET ss-json/fgw.nonce.json` → nonce, puis
  // `GET index.html` avec `Authorization: Digest <sha256(hmac_usr + hmac_pass)>`
  // où chaque HMAC-SHA256 est calculé sur le nonce à partir du SHA-256 hex du
  // champ. La réponse pose le cookie de session et rend `X-XSRF-TOKEN`, exigé
  // en en-tête de toute écriture.
  let xsrfFgw: string | null = null;
  let sessionFgw = false;

  function memoriserCookieFgw(reponse: Response): void {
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

  async function requeteFgw(
    chemin: string,
    init: RequestInit = {},
  ): Promise<Response> {
    const entetes: Record<string, string> = {
      accept: "application/json, text/plain, */*",
      ...(init.headers as Record<string, string> | undefined),
    };
    if (cookies.size > 0) entetes.cookie = enteteCookie();
    if (xsrfFgw) entetes["x-xsrf-token"] = xsrfFgw;
    const reponse = await fetchImpl(`${racine}/${chemin}`, {
      ...init,
      headers: entetes,
      signal: AbortSignal.timeout(10_000),
    });
    memoriserCookieFgw(reponse);
    return reponse;
  }

  async function lireJsonFgw(
    chemin: string,
    init: RequestInit = {},
  ): Promise<unknown> {
    const reponse = await requeteFgw(chemin, init);
    const texte = await reponse.text();
    if (reponse.status === 401 || reponse.status === 403) {
      sessionFgw = false;
      xsrfFgw = null;
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "La box SFR (FGW) a refusé la session.",
      );
    }
    if (!reponse.ok) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        `SFR FGW ${chemin} (${reponse.status}).`,
      );
    }
    // Une page de login HTML signale une session expirée, pas du JSON.
    if (/^\s*</u.test(texte)) {
      sessionFgw = false;
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "La box SFR (FGW) a rendu la page de connexion au lieu des données.",
      );
    }
    try {
      return JSON.parse(texte) as unknown;
    } catch {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "Réponse SFR (FGW) illisible.",
      );
    }
  }

  async function sessionFgwPrete(): Promise<void> {
    if (sessionFgw) return;
    if (!motDePasse) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "Mot de passe d’administration SFR absent.",
      );
    }
    const cleBlocage = `${racine}|${utilisateur}`;
    const bloqueJusqua = echecsFgw.get(cleBlocage);
    if (bloqueJusqua && Date.now() < bloqueJusqua) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "Connexion FGW temporairement bloquée après un échec : la box limite les tentatives. Vérifiez le mot de passe, puis attendez ou redémarrez l’agent.",
      );
    }

    const nonceJson = (await lireJsonFgw("ss-json/fgw.nonce.json")) as {
      nonce?: unknown;
    } | null;
    const nonce = typeof nonceJson?.nonce === "string" ? nonceJson.nonce : "";
    if (!nonce) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "La box SFR (FGW) n’a pas rendu de nonce de connexion.",
      );
    }
    const hmacUsr = await hmacSha256Hex(nonce, await sha256Hex(utilisateur));
    const hmacPass = await hmacSha256Hex(nonce, await sha256Hex(motDePasse));
    const digest = await sha256Hex(hmacUsr + hmacPass);
    const reponse = await requeteFgw("index.html", {
      headers: { authorization: `Digest ${digest}` },
    });
    memoriserCookieFgw(reponse);
    const texte = await reponse.text();
    const jeton = reponse.headers.get("x-xsrf-token");
    if (!reponse.ok || !jeton || /cpe-login/u.test(texte)) {
      echecsFgw.set(cleBlocage, Date.now() + BLOCAGE_ECHEC_FGW_MS);
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "La box SFR (FGW) a refusé les identifiants d’administration.",
      );
    }
    echecsFgw.delete(cleBlocage);
    xsrfFgw = jeton;
    sessionFgw = true;
  }

  type ReseauFgw = {
    ssid?: unknown;
    password?: unknown;
    enable?: unknown;
    netAuth?: unknown;
    encrypt?: unknown;
  };

  async function lireWifiFgw(): Promise<Record<string, unknown>> {
    await sessionFgwPrete();
    const data = (await lireJsonFgw(
      "fwmngt.cmd?request=wifi-settings",
    )) as Record<string, unknown> | null;
    if (!data || typeof data !== "object") {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "Réglages Wi-Fi SFR (FGW) illisibles.",
      );
    }
    return data;
  }

  function reseauFgw(
    data: Record<string, unknown>,
    genre: "privateNetwork" | "guestNetwork",
  ): ReseauFgw | null {
    const bande = data["2_4ghz"];
    if (typeof bande !== "object" || bande === null) return null;
    const reseau = (bande as Record<string, unknown>)[genre];
    return typeof reseau === "object" && reseau !== null
      ? (reseau as ReseauFgw)
      : null;
  }

  function texteFgw(valeur: unknown): string | null {
    return typeof valeur === "string" && valeur.trim()
      ? valeur.trim()
      : null;
  }

  /**
   * Écrit un `PUT wifi-settings`. Le corps est construit à partir de la
   * lecture courante et ne modifie QUE le réseau nommé : les autres réglages
   * (bandes, WPS, SSID principal) sont renvoyés tels quels, sinon la box
   * appliquerait des valeurs par défaut. Le mot de passe du réseau non touché
   * n'est jamais envoyé s'il n'est pas lisible : la box le conserve alors.
   */
  async function ecrireWifiFgw(input: {
    guest?: { enable: boolean; ssid?: string; password?: string };
    principal?: { ssid: string; password?: string };
  }): Promise<void> {
    await sessionFgwPrete();
    const courant = await lireWifiFgw();
    const corps: Record<string, unknown> = { ...courant };
    const bande = { ...(courant["2_4ghz"] as Record<string, unknown> | undefined) };
    const guestCourant = reseauFgw(courant, "guestNetwork") ?? {};
    const principalCourant = reseauFgw(courant, "privateNetwork") ?? {};

    if (input.guest) {
      bande.guestNetwork = {
        ...guestCourant,
        enable: input.guest.enable,
        ...(input.guest.ssid !== undefined ? { ssid: input.guest.ssid } : {}),
        ...(input.guest.password !== undefined
          ? { password: input.guest.password }
          : {}),
        // WPA2-PSK / AES : valeurs de l'interface (common.netAuth / common.encrypt).
        ...(input.guest.password !== undefined
          ? { netAuth: 7, encrypt: 0, broadcastSSID: true }
          : {}),
      };
    }

    if (input.principal) {
      if (!config.autoriserReseauPrincipal) {
        throw new ErreurMetier(
          "WIFI_BOX_INDISPONIBLE",
          "Changement du réseau principal désactivé sur ce modèle (risque de coupure Internet).",
        );
      }
      bande.privateNetwork = {
        ...principalCourant,
        ssid: input.principal.ssid,
        ...(input.principal.password !== undefined
          ? { password: input.principal.password }
          : {}),
        netAuth: 7,
        encrypt: 0,
        broadcastSSID: true,
      };
    }

    corps["2_4ghz"] = bande;
    const reponse = await requeteFgw("fwmngt.cmd?request=wifi-settings", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(corps),
    });
    if (!reponse.ok) {
      const texte = await reponse.text();
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        `La box SFR (FGW) a refusé l’écriture Wi-Fi (${reponse.status}) : ${texte.slice(0, 160)}`,
      );
    }
  }

  async function creerCleFgw(input: { dureeHeures: number }): Promise<CleInvite> {
    const ssid = config.ssidInvite?.trim() || "SFR_GUEST";
    const cle = genererCleInvite();
    await ecrireWifiFgw({
      guest: { enable: true, ssid, password: cle },
    });
    const maintenant = config.maintenant?.() ?? new Date();
    return {
      // La clé est dans l'identifiant : au moment de révoquer l'ANCIENNE clé,
      // l'adapter peut vérifier que la box porte bien encore celle-ci. Sinon
      // (rotation déjà appliquée), il ne coupe pas le réseau invité — cela
      // couperait la nouvelle clé que le voyageur vient de recevoir.
      externalId: `fgw:${cle}`,
      cle,
      ssid,
      expireLe: new Date(
        maintenant.getTime() + input.dureeHeures * 3_600_000,
      ).toISOString(),
    };
  }

  async function revoquerFgw(externalId: string): Promise<void> {
    const prefixe = "fgw:";
    if (!externalId.startsWith(prefixe)) return;
    const ancienne = externalId.slice(prefixe.length);
    if (!ancienne) return;
    const data = await lireWifiFgw();
    const courante = texteFgw(
      reseauFgw(data, "guestNetwork")?.password,
    );
    if (courante !== ancienne) return;
    await ecrireWifiFgw({ guest: { enable: false } });
  }

  async function lirePrincipalFgw(): Promise<ReseauPrincipal | null> {
    const data = await lireWifiFgw();
    const principal = reseauFgw(data, "privateNetwork");
    const ssid = texteFgw(principal?.ssid);
    if (!ssid) return null;
    return { ssid, cle: texteFgw(principal?.password) };
  }

  async function lireInviteFgw(): Promise<ReseauInvite | null> {
    const data = await lireWifiFgw();
    const guest = reseauFgw(data, "guestNetwork");
    if (!guest) return null;
    return {
      actif: Boolean(guest.enable),
      ssid: texteFgw(guest.ssid),
      cleDefinie: Boolean(texteFgw(guest.password)),
    };
  }

  async function changerPrincipalFgw(input: {
    ssid: string;
    cle: string;
  }): Promise<ReseauPrincipal> {
    if (!config.autoriserReseauPrincipal) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "Changement du réseau principal désactivé sur ce modèle (risque de coupure Internet).",
      );
    }
    await ecrireWifiFgw({
      principal: { ssid: input.ssid, password: input.cle },
    });
    return input;
  }

  async function fgwDisponible(): Promise<boolean> {
    // Sonde sans identifiant : la page de nonce n'existe que sur FGW.
    try {
      const reponse = await fetchImpl(`${racine}/ss-json/fgw.nonce.json`, {
        signal: AbortSignal.timeout(3_000),
      });
      if (!reponse.ok) return false;
      const corps = (await reponse.json()) as { nonce?: unknown } | null;
      return typeof corps?.nonce === "string" && corps.nonce.length > 0;
    } catch {
      return false;
    }
  }

  // --- Détection de variante --------------------------------------------
  async function garantirVariante(): Promise<"neufbox" | "nb6vac" | "fgw"> {
    if (varianteActive) return varianteActive;
    // Sans mot de passe, aucune variante ne peut aboutir : on ne sonde même
    // pas, pour ne pas ajouter de requêtes inutiles (ni de tentative comptée).
    if (!motDePasse) {
      throw new ErreurMetier(
        "WIFI_BOX_INDISPONIBLE",
        "Mot de passe d’administration SFR absent.",
      );
    }

    // FGW d'abord : sa sonde (`ss-json/fgw.nonce.json`) est publique et ne
    // consomme aucune tentative de connexion. Les deux autres variantes
    // tentent chacune un mot de passe, et la box bloque au bout de quelques
    // essais : c'est exactement ce qu'il ne faut pas provoquer sur une box en
    // production.
    if (await fgwDisponible()) {
      try {
        await sessionFgwPrete();
        varianteActive = "fgw";
        return varianteActive;
      } catch {
        // Le nonce répond mais le login échoue : identifiants probablement
        // faux. On ne tente pas les autres variantes, qui échoueraient de la
        // même façon en comptant, elles, une tentative de plus.
        throw new ErreurMetier(
          "WIFI_BOX_INDISPONIBLE",
          "Box SFR (FGW) détectée, mais connexion refusée : vérifiez le mot de passe d’administration.",
        );
      }
    }

    try {
      await sessionNeufbox();
      varianteActive = "neufbox";
      return varianteActive;
    } catch {
      try {
        await sessionWebPrete();
        varianteActive = "nb6vac";
        return varianteActive;
      } catch (erreur) {
        throw erreur instanceof ErreurMetier
          ? erreur
          : new ErreurMetier(
              "WIFI_BOX_INDISPONIBLE",
              "Aucune interface SFR (neufbox, NB6VAC ou FGW) n’a répondu.",
            );
      }
    }
  }

  /** Lit le SSID/clé d'un namespace wlan (2,4 GHz) ou wlan5 (5 GHz). */
  async function lireWlanXml(
    namespace: "wlan" | "wlan5",
  ): Promise<ReseauPrincipal | null> {
    const xml = await appelerXml(`${namespace}.getInfo`);
    const debut = xml.indexOf("<wl0");
    if (debut < 0) return null;
    const fin = xml.indexOf(">", debut);
    const balise = xml.slice(debut, fin < 0 ? undefined : fin);
    const ssid = valeurAttribut(balise, "ssid")?.trim() ?? "";
    if (!ssid) return null;
    const cle = valeurAttribut(balise, "wpakey");
    return { ssid, cle: cle && cle.length > 0 ? cle : null };
  }

  async function changerWlanXml(
    namespace: "wlan" | "wlan5",
    input: { ssid: string; cle: string },
  ): Promise<void> {
    const courant = await sessionNeufbox();
    await appelerXml(
      `${namespace}.setWl0Ssid`,
      { token: courant, ssid: input.ssid },
      true,
    );
    await appelerXml(
      `${namespace}.setWl0Wpakey`,
      { token: courant, wpakey: input.cle },
      true,
    );
  }

  async function lirePrincipalWeb(): Promise<ReseauPrincipal | null> {
    await sessionWebPrete();
    const configPage = await requeteWeb("/wifi/config");
    const configForm = extraireFormulaire(
      await configPage.text(),
      "form_access_point_config",
    );
    const ssid = configForm?.champs.ap_ssid?.trim() ?? "";
    if (!ssid) return null;
    const secuPage = await requeteWeb("/wifi/security");
    const secuForm = extraireFormulaire(
      await secuPage.text(),
      "form_wlan_encryption",
    );
    const cle = secuForm?.champs.wlan_wpakey ?? null;
    return { ssid, cle: cle && cle.length > 0 ? cle : null };
  }

  async function changerPrincipalWeb(input: {
    ssid: string;
    cle: string;
  }): Promise<void> {
    await sessionWebPrete();
    await soumettreFormulaire(
      "/wifi/config",
      "form_access_point_config",
      { ap_ssid: input.ssid },
      "ap_post",
    );
    await soumettreFormulaire(
      "/wifi/security",
      "form_wlan_encryption",
      { wlan_wpakey: input.cle },
      "submit_ap",
    );
    // Certains modèles exposent aussi une radio 5 GHz distincte : on applique
    // la même valeur si le formulaire existe, sans échouer quand il est absent.
    try {
      await soumettreFormulaire(
        "/wifi/config",
        "form_access_point_config",
        { ap_ssid_ac: input.ssid },
        "ac_post",
      );
      await soumettreFormulaire(
        "/wifi/security",
        "form_wlan_ac_encryption",
        { wlan_ac_wpakey: input.cle },
        "submit_ac",
      );
    } catch {
      // Radio 5 GHz absente de ce modèle : le 2,4 GHz a bien été appliqué.
    }
  }

  async function creerCleNeufbox(input: {
    dureeHeures: number;
  }): Promise<CleInvite> {
    const courant = await sessionNeufbox();
    const ssid = config.ssidInvite?.trim();
    if (ssid) {
      await appelerXml("guest.setSsid", { token: courant, ssid }, true);
    }
    const cle = genererCleInvite();
    await appelerXml("guest.setWpakey", { token: courant, wpakey: cle }, true);
    await appelerXml("guest.enable", { token: courant }, true);
    const maintenant = config.maintenant?.() ?? new Date();
    return {
      externalId: "guest",
      cle,
      ssid: ssid ?? "SFR_GUEST",
      expireLe: new Date(
        maintenant.getTime() + input.dureeHeures * 3_600_000,
      ).toISOString(),
    };
  }

  async function creerCleWeb(input: { dureeHeures: number }): Promise<CleInvite> {
    await sessionWebPrete();
    const ssid = config.ssidInvite?.trim() ?? "SFR_GUEST";
    await soumettreFormulaire(
      "/wifi/config",
      "form_access_point_config",
      { guest_active: "on", guest_ssid: ssid, guest_schedule: "0" },
      "guest_post",
    );
    const cle = genererCleInvite();
    await soumettreFormulaire(
      "/wifi/security",
      "form_wlan_guest_encryption",
      { wlan_guest_wpakey: cle },
      "submit_guest",
    );
    const maintenant = config.maintenant?.() ?? new Date();
    return {
      externalId: "guest",
      cle,
      ssid,
      expireLe: new Date(
        maintenant.getTime() + input.dureeHeures * 3_600_000,
      ).toISOString(),
    };
  }

  return {
    nom: "SFR Box",

    async estDisponible() {
      try {
        const variante = await garantirVariante();
        // Variante forcée : `garantirVariante` ne teste pas la connexion.
        // On vérifie donc le login FGW et la lecture des réglages ici pour ne
        // pas annoncer disponible une box dont le mot de passe est faux.
        if (variante === "fgw") {
          await sessionFgwPrete();
          await lireWifiFgw();
        }
        return true;
      } catch {
        return false;
      }
    },

    async creerCle(input) {
      const variante = await garantirVariante();
      if (variante === "fgw") return creerCleFgw(input);
      return variante === "neufbox"
        ? creerCleNeufbox(input)
        : creerCleWeb(input);
    },

    async revoquerCle(input) {
      const variante = await garantirVariante();
      if (variante === "fgw") {
        await revoquerFgw(input.externalId);
        return;
      }
      if (variante === "neufbox") {
        const courant = await sessionNeufbox();
        await appelerXml("guest.disable", { token: courant }, true);
        return;
      }
      await sessionWebPrete();
      await soumettreFormulaire(
        "/wifi/config",
        "form_access_point_config",
        { guest_active: "off" },
        "guest_post",
      );
    },

    async lireReseauPrincipal(): Promise<ReseauPrincipal | null> {
      const variante = await garantirVariante();
      if (variante === "fgw") return lirePrincipalFgw();
      if (variante === "nb6vac") return lirePrincipalWeb();
      try {
        return await lireWlanXml("wlan");
      } catch {
        return lireWlanXml("wlan5");
      }
    },

    /** Diagnostic en lecture seule : ne modifie jamais le réseau invité. */
    async lireReseauInvite(): Promise<ReseauInvite | null> {
      const variante = await garantirVariante();
      return variante === "fgw" ? lireInviteFgw() : null;
    },

    async changerReseauPrincipal(input: {
      ssid: string;
      cle: string;
    }): Promise<ReseauPrincipal> {
      const variante = await garantirVariante();
      if (variante === "fgw") return changerPrincipalFgw(input);
      if (variante === "nb6vac") {
        await changerPrincipalWeb(input);
        return input;
      }
      await changerWlanXml("wlan", input);
      // La radio 5 GHz peut ne pas exister : on l'applique si elle répond.
      try {
        await lireWlanXml("wlan5");
        await changerWlanXml("wlan5", input);
      } catch {
        // Modèle 2,4 GHz uniquement.
      }
      return input;
    },
  };
}