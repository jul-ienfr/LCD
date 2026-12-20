/**
 * Adapter SFR Box 8 Fibre (GR140IG) — variante FGW.
 *
 * Tout est simulé : aucun appel vers une box réelle. Ce que ces tests
 * verrouillent :
 *  - le login Digest HMAC-SHA256 sur nonce et le jeton XSRF ;
 *  - l'écriture ne touche QUE `2_4ghz.guestNetwork`, jamais le réseau
 *    principal ni les autres bandes ;
 *  - une rotation ne coupe pas le réseau invité en révoquant l'ancienne clé ;
 *  - un mot de passe refusé n'est pas rejoué en boucle (la box bloque).
 */
import { createHash, createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { creerWifiSfr, type ConfigSfr } from "@/infrastructure/adapters/wifi-invite/sfr";
import { aWifiInviteLecture, aWifiPrincipal } from "@/application/ports/wifi-invite";

const BASE = "http://box-fgw.test";
const NONCE = "nonce-abc";
const XSRF = "xsrf-token";
const UTILISATEUR = "admin";
const MOT_DE_PASSE = "MotDePasse-Box";

interface Appel {
  url: string;
  methode: string;
  corps: string;
  authorization: string;
  xsrf: string;
}

type Routeur = (appel: Appel) => Response | { statut: number; json?: unknown; texte?: string; entetes?: Record<string, string | undefined> };

function digestAttendu(nonce: string): string {
  const sha = (valeur: string) =>
    createHash("sha256").update(valeur).digest("hex");
  const hmac = (message: string) =>
    createHmac("sha256", nonce).update(message).digest("hex");
  return createHash("sha256")
    .update(hmac(sha(UTILISATEUR)) + hmac(sha(MOT_DE_PASSE)))
    .digest("hex");
}

function reglages(): Record<string, unknown> {
  return {
    "2_4ghz": {
      privateNetwork: {
        enable: true,
        ssid: "Maison",
        password: "CleMaison",
        netAuth: 7,
        encrypt: 0,
        broadcastSSID: true,
      },
      guestNetwork: {
        enable: false,
        ssid: "SFR_GUEST",
        password: "AncienneCle",
        netAuth: 7,
        encrypt: 0,
        broadcastSSID: false,
      },
    },
    "5ghz": {
      privateNetwork: { enable: true, ssid: "Maison_5G", password: "Cle5G" },
      guestNetwork: { enable: false, ssid: "SFR_GUEST_5G", password: "Old5G" },
    },
    wps: 0,
  };
}

function routeurStandard(
  appels: Appel[],
  options: { motDePasseFaux?: boolean; settings?: () => Record<string, unknown> } = {},
): Routeur {
  return (appel) => {
    const chemin = new URL(appel.url).pathname + new URL(appel.url).search;
    if (chemin === "/ss-json/fgw.nonce.json") {
      return {
        statut: 200,
        json: { nonce: NONCE },
        entetes: { "set-cookie": "SESSIONID=session-1; Path=/; HttpOnly" },
      };
    }
    if (chemin === "/index.html") {
      if (options.motDePasseFaux || appel.authorization !== `Digest ${digestAttendu(NONCE)}`) {
        return {
          statut: 401,
          texte: "<html><body class='cpe-login'>login</body></html>",
          entetes: { "set-cookie": "SESSIONID=session-1; Path=/" },
        };
      }
      return {
        statut: 200,
        texte: "<html><body id='main'>ok</body></html>",
        entetes: { "x-xsrf-token": XSRF, "set-cookie": "SESSIONID=session-1; Path=/" },
      };
    }
    if (chemin.startsWith("/fwmngt.cmd?request=wifi-settings")) {
      if (appel.methode === "PUT") {
        return { statut: 200, json: {} };
      }
      return { statut: 200, json: options.settings?.() ?? reglages() };
    }
    return { statut: 404, texte: "introuvable" };
  };
}

function mock(routeur: Routeur) {
  const appels: Appel[] = [];
  const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const entetes = new Headers(init?.headers);
    const appel: Appel = {
      url: String(url),
      methode: init?.method ?? "GET",
      corps: init?.body ? String(init.body) : "",
      authorization: entetes.get("authorization") ?? "",
      xsrf: entetes.get("x-xsrf-token") ?? "",
    };
    appels.push(appel);
    const resultat = routeur(appel);
    if (resultat instanceof Response) return resultat;
    const entetesReponse = Object.fromEntries(
      Object.entries(resultat.entetes ?? {}).filter(
        (entree): entree is [string, string] => typeof entree[1] === "string",
      ),
    );
    return new Response(
      resultat.json !== undefined
        ? JSON.stringify(resultat.json)
        : resultat.texte ?? "",
      {
        status: resultat.statut,
        headers: {
          "content-type": resultat.json !== undefined ? "application/json" : "text/html",
          ...entetesReponse,
        },
      },
    );
  }) as typeof fetch;
  return { fetchImpl, appels };
}

function config(fetchImpl: typeof fetch, surcharge: Partial<ConfigSfr> = {}): ConfigSfr {
  return {
    operateur: "sfr",
    baseUrl: BASE,
    adminUser: UTILISATEUR,
    adminPassword: MOT_DE_PASSE,
    ssidInvite: "LCD-Guest-log1",
    variante: "fgw",
    fetchImpl,
    maintenant: () => new Date("2026-12-05T10:00:00.000Z"),
    ...surcharge,
  };
}

function putSettings(appels: Appel[]): Record<string, unknown>[] {
  return appels
    .filter(
      (appel) =>
        appel.methode === "PUT" &&
        new URL(appel.url).searchParams.get("request") === "wifi-settings",
    )
    .map((appel) => JSON.parse(appel.corps) as Record<string, unknown>);
}

describe("SFR FGW : disponibilité et login", () => {
  it("s'authentifie par Digest HMAC-SHA256 et garde le jeton XSRF", async () => {
    const { fetchImpl, appels } = mock(routeurStandard([]));
    const port = creerWifiSfr(config(fetchImpl));
    expect(await port.estDisponible()).toBe(true);
    const login = appels.find((appel) => appel.url.endsWith("/index.html"));
    expect(login?.authorization).toBe(`Digest ${digestAttendu(NONCE)}`);
    const settings = appels.find((appel) =>
      appel.url.includes("request=wifi-settings"),
    );
    expect(settings?.xsrf).toBe(XSRF);
  });

  it("ne rejoue pas un mot de passe refusé (blocage anti-verrouillage)", async () => {
    const { fetchImpl, appels } = mock(routeurStandard([], { motDePasseFaux: true }));
    const baseFaux = "http://box-fgw-mot-de-passe-faux.test";
    const premier = creerWifiSfr(config(fetchImpl, { baseUrl: baseFaux }));
    expect(await premier.estDisponible()).toBe(false);
    const second = creerWifiSfr(config(fetchImpl, { baseUrl: baseFaux }));
    expect(await second.estDisponible()).toBe(false);
    expect(
      appels.filter((appel) => appel.url.endsWith("/index.html")),
    ).toHaveLength(1);
  });
});

describe("SFR FGW : clé invitée", () => {
  it("crée la clé et n'écrit que le réseau invité du 2,4 GHz", async () => {
    let courants = reglages();
    const { fetchImpl, appels } = mock(
      routeurStandard([], {
        settings: () => courants,
      }),
    );
    const port = creerWifiSfr(config(fetchImpl));
    const cle = await port.creerCle({ dureeHeures: 24, libelle: "RES-1" });
    expect(cle.ssid).toBe("LCD-Guest-log1");
    expect(cle.cle).toHaveLength(12);
    expect(cle.externalId).toBe(`fgw:${cle.cle}`);
    expect(cle.expireLe).toBe("2026-12-06T10:00:00.000Z");

    const [corps] = putSettings(appels);
    const bande = corps!["2_4ghz"] as Record<string, unknown>;
    const guest = bande.guestNetwork as Record<string, unknown>;
    expect(guest).toMatchObject({
      enable: true,
      ssid: "LCD-Guest-log1",
      password: cle.cle,
      netAuth: 7,
      encrypt: 0,
      broadcastSSID: true,
    });
    const prive = bande.privateNetwork as Record<string, unknown>;
    expect(prive).toMatchObject({ ssid: "Maison", password: "CleMaison" });
    const cinq = corps!["5ghz"] as Record<string, unknown>;
    expect(cinq.guestNetwork).toMatchObject({ ssid: "SFR_GUEST_5G" });
    expect(corps!.wps).toBe(0);
    // La fixture n'a pas été modifiée par l'adapter.
    courants = reglages();
  });

  it("ne coupe pas le réseau invité quand l'ancienne clé a déjà été remplacée", async () => {
    const { fetchImpl, appels } = mock(
      routeurStandard([], {
        settings: () => {
          const data = reglages();
          (
            data["2_4ghz"] as Record<string, unknown>
          ).guestNetwork = {
            enable: true,
            ssid: "LCD-Guest-log1",
            password: "NouvelleCle12",
          };
          return data;
        },
      }),
    );
    const port = creerWifiSfr(config(fetchImpl));
    await port.revoquerCle({ externalId: "fgw:AncienneCle" });
    expect(putSettings(appels)).toHaveLength(0);
  });

  it("coupe le réseau invité si la box porte encore l'ancienne clé", async () => {
    const { fetchImpl, appels } = mock(routeurStandard([]));
    const port = creerWifiSfr(config(fetchImpl));
    await port.revoquerCle({ externalId: "fgw:AncienneCle" });
    const [corps] = putSettings(appels);
    expect(
      (corps!["2_4ghz"] as Record<string, unknown>).guestNetwork,
    ).toMatchObject({ enable: false });
  });
});

describe("SFR FGW : réseau principal", () => {
  it("lit le réseau principal sans écrire", async () => {
    const { fetchImpl, appels } = mock(routeurStandard([]));
    const port = creerWifiSfr(config(fetchImpl));
    expect(await port.lireReseauPrincipal()).toEqual({
      ssid: "Maison",
      cle: "CleMaison",
    });
    expect(putSettings(appels)).toHaveLength(0);
  });

  it("expose l'état invité en lecture sans jamais rendre la clé", async () => {
    const { fetchImpl, appels } = mock(routeurStandard([]));
    const port = creerWifiSfr(config(fetchImpl));
    expect(aWifiInviteLecture(port)).toBe(true);
    const etat = await port.lireReseauInvite();
    expect(etat).toEqual({
      actif: false,
      ssid: "SFR_GUEST",
      cleDefinie: true,
    });
    expect(JSON.stringify(etat)).not.toContain("AncienneCle");
    expect(putSettings(appels)).toHaveLength(0);
  });

  it("refuse le changement du réseau principal par défaut", async () => {
    const { fetchImpl, appels } = mock(routeurStandard([]));
    const port = creerWifiSfr(config(fetchImpl));
    expect(aWifiPrincipal(port)).toBe(true);
    await expect(
      port.changerReseauPrincipal({ ssid: "Nouveau", cle: "NouvelleCle123" }),
    ).rejects.toThrow();
    expect(putSettings(appels)).toHaveLength(0);
  });

  it("ne touche au réseau principal que si l'option est explicitement activée", async () => {
    const { fetchImpl, appels } = mock(routeurStandard([]));
    const port = creerWifiSfr(
      config(fetchImpl, { autoriserReseauPrincipal: true }),
    );
    await port.changerReseauPrincipal({
      ssid: "Maison",
      cle: "NouvelleCle123",
    });
    const [corps] = putSettings(appels);
    const bande = corps!["2_4ghz"] as Record<string, unknown>;
    expect(bande.privateNetwork).toMatchObject({
      ssid: "Maison",
      password: "NouvelleCle123",
    });
    expect(bande.guestNetwork).toMatchObject({ password: "AncienneCle" });
  });
});
