/**
 * Tests de la capacité « réseau principal » sur les adapters Freebox et
 * Livebox : lecture, changement, exclusion du réseau invité et repli sur le
 * mot de passe d'usine Livebox (mocks, aucun réseau réel).
 */
import { describe, expect, it } from "vitest";
import { creerWifiFreebox } from "@/infrastructure/adapters/wifi-invite/freebox";
import { creerWifiLivebox } from "@/infrastructure/adapters/wifi-invite/livebox";

// --- Freebox -----------------------------------------------------------

interface AppelFreebox {
  url: string;
  methode: string;
  corps: string;
}

function mockFreebox(bss: unknown[], surPut?: (corps: string) => void) {
  const appels: AppelFreebox[] = [];
  const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
    appels.push({
      url: String(url),
      methode: init?.method ?? "GET",
      corps: init?.body ? String(init.body) : "",
    });
    const u = String(url);
    if (u.endsWith("/login/")) {
      return Response.json({ success: true, result: { challenge: "c" } });
    }
    if (u.endsWith("/login/session/")) {
      return Response.json({
        success: true,
        result: { session_token: "jeton" },
      });
    }
    if (u.endsWith("/wifi/bss/") && (init?.method ?? "GET") === "GET") {
      return Response.json({ success: true, result: bss });
    }
    if (u.includes("/wifi/bss/") && init?.method === "PUT") {
      surPut?.(String(init.body));
      return Response.json({ success: true, result: {} });
    }
    return Response.json({ success: false, msg: "route inconnue" });
  }) as typeof fetch;
  return { fetchImpl, appels };
}

const BSS = [
  {
    id: "b1",
    config: { ssid: "Freebox-AAAA", key: "cle-principale", enabled: true },
  },
  {
    id: "b2",
    config: { ssid: "Freebox-AAAA", key: "cle-principale", enabled: true },
  },
  {
    id: "g1",
    config: { ssid: "LCD-Guest-log1", key: "cle-invitee", enabled: true },
  },
];

function freebox(bss: unknown[], surPut?: (corps: string) => void) {
  return creerWifiFreebox({
    operateur: "free",
    baseUrl: "http://fbx.test",
    appId: "fr.lcd.test",
    appToken: "secret",
    ssidInvite: "LCD-Guest-log1",
    fetchImpl: mockFreebox(bss, surPut).fetchImpl,
  });
}

describe("Freebox : réseau principal", () => {
  it("lit le BSS principal et ignore l'invité", async () => {
    await expect(freebox(BSS).lireReseauPrincipal()).resolves.toEqual({
      ssid: "Freebox-AAAA",
      cle: "cle-principale",
    });
  });

  it("rend null sans BSS", async () => {
    await expect(freebox([]).lireReseauPrincipal()).resolves.toBeNull();
  });

  it("change tous les BSS principaux et préserve leur config", async () => {
    const corps: string[] = [];
    await freebox(BSS, (c) => corps.push(c)).changerReseauPrincipal({
      ssid: "Nouveau",
      cle: "nouvelle-cle",
    });
    expect(corps).toHaveLength(2);
    for (const brut of corps) {
      const envoye = JSON.parse(brut) as {
        config: { ssid: string; key: string; enabled: boolean };
      };
      expect(envoye.config).toMatchObject({
        ssid: "Nouveau",
        key: "nouvelle-cle",
        enabled: true,
      });
    }
  });

  it("lève si aucun BSS principal n'existe", async () => {
    const inviteOnly = [BSS[2]];
    await expect(
      freebox(inviteOnly).changerReseauPrincipal({
        ssid: "Nouveau",
        cle: "nouvelle-cle",
      }),
    ).rejects.toThrow(/BSS principal/u);
  });
});

// --- Livebox -----------------------------------------------------------

interface AppelWs {
  service: string;
  methode: string;
  parametres: Record<string, unknown>;
}

type RouteurWs = (
  appel: AppelWs,
) =>
  | { status?: number; data?: unknown; errors?: { description?: string }[] }
  | undefined;

function mockLivebox(extra?: RouteurWs) {
  const appels: AppelWs[] = [];
  const fetchImpl = (async (_url: RequestInfo | URL, init?: RequestInit) => {
    const corps = JSON.parse(String(init?.body)) as {
      service: string;
      method: string;
      parameters: Record<string, unknown>;
    };
    const appel: AppelWs = {
      service: corps.service,
      methode: corps.method,
      parametres: corps.parameters,
    };
    appels.push(appel);
    const special = extra?.(appel);
    if (special) return Response.json(special);
    if (appel.service === "sah.Device.Information") {
      return Response.json({ status: 0, data: { contextID: "ctx" } });
    }
    return Response.json({
      status: 1,
      errors: [{ description: "inconnu" }],
    });
  }) as typeof fetch;
  return { fetchImpl, appels };
}

const VAP = {
  vap2g0: {
    SSID: "Livebox-1234",
    Security: { KeyPassPhrase: "cle-principale" },
  },
  vap2g0guest: {
    SSID: "LCD-Guest-log1",
    Security: { KeyPassPhrase: "cle-invitee" },
  },
};

function routeurWlan(vap: Record<string, unknown>): RouteurWs {
  return (appel) =>
    appel.service === "NeMo.Intf.lan" && appel.methode === "getMIBs"
      ? { status: 0, data: { wlanvap: vap } }
      : appel.service === "NeMo.Intf.lan"
        ? { status: 0, data: {} }
        : undefined;
}

function livebox(
  vap: Record<string, unknown>,
  options: { adminPassword?: string; cleWifiPrincipale?: string } = {},
) {
  return creerWifiLivebox({
    operateur: "orange",
    baseUrl: "http://lbx.test",
    adminPassword: options.adminPassword,
    cleWifiPrincipale: options.cleWifiPrincipale,
    ssidInvite: "LCD-Guest-log1",
    fetchImpl: mockLivebox(routeurWlan(vap)).fetchImpl,
  });
}

describe("Livebox : réseau principal", () => {
  it("lit l'interface principale, pas l'invitée", async () => {
    await expect(
      livebox(VAP, { adminPassword: "secret" }).lireReseauPrincipal(),
    ).resolves.toEqual({ ssid: "Livebox-1234", cle: "cle-principale" });
  });

  it("change le SSID et la clé sur l'interface principale", async () => {
    const { fetchImpl, appels } = mockLivebox(routeurWlan(VAP));
    const box = creerWifiLivebox({
      operateur: "orange",
      baseUrl: "http://lbx.test",
      adminPassword: "secret",
      ssidInvite: "LCD-Guest-log1",
      fetchImpl,
    });
    await box.changerReseauPrincipal({
      ssid: "Nouveau",
      cle: "nouvelle-cle",
    });
    const ecriture = appels.find((a) => a.methode === "setWLANConfig")!;
    const mibs = ecriture.parametres.mibs as {
      wlanvap: Record<
        string,
        { SSID?: string; Security?: { KeyPassPhrase?: string } }
      >;
    };
    expect(Object.keys(mibs.wlanvap)).toEqual(["vap2g0"]);
    expect(mibs.wlanvap.vap2g0).toMatchObject({
      SSID: "Nouveau",
      Security: { KeyPassPhrase: "nouvelle-cle" },
    });
  });

  it("utilise le mot de passe d'usine dérivé de la clé d'étiquette", async () => {
    const { fetchImpl, appels } = mockLivebox();
    const box = creerWifiLivebox({
      operateur: "orange",
      baseUrl: "http://lbx.test",
      cleWifiPrincipale: "ABCDEFGH1234",
      ssidInvite: "LCD-Guest-log1",
      fetchImpl,
    });
    await box.estDisponible();
    expect(appels[0]?.parametres).toMatchObject({
      username: "admin",
      password: "ABCDEFGH",
    });
  });

  it("lève si aucune interface principale n'existe", async () => {
    const box = livebox(
      { vap2g0guest: { SSID: "LCD-Guest-log1" } },
      { adminPassword: "secret" },
    );
    await expect(
      box.changerReseauPrincipal({ ssid: "Nouveau", cle: "nouvelle-cle" }),
    ).rejects.toThrow(/principale/u);
  });
});
