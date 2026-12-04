/**
 * Tests de l'adapter Freebox : session HMAC-SHA1, création d'une clé invité
 * (`accessType: net_only`, durée, quota) et révocation idempotente.
 */
import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { creerWifiFreebox } from "@/infrastructure/adapters/wifi-invite/freebox";
import { ErreurMetier } from "@/domain/erreurs";

const BASE = "http://fbx.test";
const APP_ID = "fr.lcd.test";
const TOKEN = "jeton-app-test";
const DEFI = "defi-123";
const JETON = "session-xyz";

interface Appel {
  url: string;
  methode: string;
  entetes: Record<string, string>;
  corps: string;
}

type Routeur = (appel: Appel) => { statut?: number; corps: unknown };

function mock(routeur: Routeur) {
  const appels: Appel[] = [];
  const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const appel: Appel = {
      url: String(url),
      methode: init?.method ?? "GET",
      entetes: (init?.headers ?? {}) as Record<string, string>,
      corps: init?.body ? String(init.body) : "",
    };
    appels.push(appel);
    const { statut = 200, corps } = routeur(appel);
    return new Response(JSON.stringify(corps), {
      status: statut,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
  return { fetchImpl, appels };
}

function routeurStandard(extra?: Routeur): Routeur {
  return (appel) => {
    const special = extra?.(appel);
    if (special) return special;
    if (appel.url.endsWith("/login/")) {
      return { corps: { success: true, result: { challenge: DEFI } } };
    }
    if (appel.url.endsWith("/login/session/")) {
      return { corps: { success: true, result: { session_token: JETON } } };
    }
    if (appel.url.endsWith("/wifi/custom_key/") && appel.methode === "POST") {
      return {
        corps: { success: true, result: { id: 7, key: "CleBox123456" } },
      };
    }
    if (appel.url.endsWith("/wifi/custom_key/7") && appel.methode === "DELETE") {
      return { corps: { success: true } };
    }
    return { statut: 500, corps: { success: false, msg: "route inconnue" } };
  };
}

function config(fetchImpl: typeof fetch) {
  return {
    operateur: "free" as const,
    baseUrl: BASE,
    appId: APP_ID,
    appToken: TOKEN,
    ssidInvite: "LCD-Guest-log1",
    fetchImpl,
    maintenant: () => new Date("2026-12-01T10:00:00.000Z"),
  };
}

describe("wifi Freebox : versions d'API", () => {
  it("suit /api_version quand la box annonce une version plus ancienne", async () => {
    const { fetchImpl, appels } = mock((appel) => {
      if (appel.url.endsWith("/api_version")) {
        return { corps: { api_version: "4.0", device_name: "Freebox" } };
      }
      if (appel.url.includes("/api/v4/login/") && !appel.url.endsWith("session/")) {
        return { corps: { success: true, result: { challenge: DEFI } } };
      }
      if (appel.url.endsWith("/api/v4/login/session/")) {
        return { corps: { success: true, result: { session_token: JETON } } };
      }
      if (appel.url.includes("/api/v4/wifi/custom_key/") && appel.methode === "POST") {
        return {
          corps: { success: true, result: { id: 7, key: "CleBox123456" } },
        };
      }
      return { statut: 404, corps: { success: false, msg: "absent" } };
    });
    const box = creerWifiFreebox(config(fetchImpl));
    expect(await box.estDisponible()).toBe(true);
    expect(appels.some((appel) => appel.url.includes("/api/v4/login/"))).toBe(true);
  });

  it("respecte une version forcée sans interroger /api_version", async () => {
    const { fetchImpl, appels } = mock((appel) => {
      if (appel.url.includes("/api/v4/login/") && !appel.url.endsWith("session/")) {
        return { corps: { success: true, result: { challenge: DEFI } } };
      }
      if (appel.url.endsWith("/api/v4/login/session/")) {
        return { corps: { success: true, result: { session_token: JETON } } };
      }
      return { statut: 404, corps: { success: false, msg: "absent" } };
    });
    const box = creerWifiFreebox({ ...config(fetchImpl), apiVersion: "4" });
    expect(await box.estDisponible()).toBe(true);
    expect(appels.some((appel) => appel.url.endsWith("/api_version"))).toBe(false);
  });
});

describe("wifi Freebox : disponibilité", () => {
  it("est indisponible sans appId ni appToken", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const box = creerWifiFreebox({
      operateur: "free",
      baseUrl: BASE,
      fetchImpl,
    });
    expect(await box.estDisponible()).toBe(false);
    expect(appels).toHaveLength(0);
  });

  it("ouvre une session une seule fois", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const box = creerWifiFreebox(config(fetchImpl));
    expect(await box.estDisponible()).toBe(true);
    expect(await box.estDisponible()).toBe(true);
    expect(appels.filter((a) => a.url.endsWith("/login/"))).toHaveLength(1);
  });

  it("est indisponible si la box refuse le login", async () => {
    const { fetchImpl } = mock((appel) =>
      appel.url.endsWith("/login/")
        ? { statut: 403, corps: { success: false, msg: "refusé" } }
        : { statut: 500, corps: {} },
    );
    const box = creerWifiFreebox(config(fetchImpl));
    expect(await box.estDisponible()).toBe(false);
  });
});

describe("wifi Freebox : création de clé", () => {
  it("signe le challenge en HMAC-SHA1 et crée une clé net_only", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const box = creerWifiFreebox(config(fetchImpl));
    const cle = await box.creerCle({
      dureeHeures: 76,
      maxAppareils: 4,
      libelle: "Résa Test",
    });

    expect(cle).toEqual({
      externalId: "7",
      cle: "CleBox123456",
      ssid: "LCD-Guest-log1",
      expireLe: "2026-12-04T14:00:00.000Z",
    });

    const session = appels.find((a) => a.url.endsWith("/login/session/"))!;
    const corpsSession = JSON.parse(session.corps) as {
      app_id: string;
      password: string;
    };
    expect(corpsSession.app_id).toBe(APP_ID);
    expect(corpsSession.password).toBe(
      createHmac("sha1", TOKEN).update(DEFI).digest("hex"),
    );

    const creation = appels.find(
      (a) => a.url.endsWith("/wifi/custom_key/") && a.methode === "POST",
    )!;
    expect(creation.entetes["X-Fbx-App-Auth"]).toBe(JETON);
    const corps = JSON.parse(creation.corps) as {
      params: Record<string, unknown>;
    };
    expect(corps.params).toEqual({
      accessType: "net_only",
      description: "Résa Test",
      duration: 76 * 3_600,
      maxUseCount: 4,
      key: "",
    });
  });

  it("applique les défauts d'appareils et de libellé", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const box = creerWifiFreebox(config(fetchImpl));
    await box.creerCle({ dureeHeures: 1, libelle: "LCD log1" });
    const creation = appels.find(
      (a) => a.url.endsWith("/wifi/custom_key/") && a.methode === "POST",
    )!;
    const corps = JSON.parse(creation.corps) as { params: { maxUseCount: number } };
    expect(corps.params.maxUseCount).toBe(0);
  });

  it("refuse de créer sans SSID configuré", async () => {
    const { fetchImpl } = mock(routeurStandard());
    const box = creerWifiFreebox({
      ...config(fetchImpl),
      ssidInvite: undefined,
    });
    await expect(
      box.creerCle({ dureeHeures: 24, libelle: "x" }),
    ).rejects.toThrow(/SSID/u);
  });

  it("lève si la box ne renvoie pas de clé", async () => {
    const { fetchImpl } = mock((appel) =>
      appel.url.endsWith("/wifi/custom_key/")
        ? { corps: { success: true, result: { id: 7 } } }
        : routeurStandard()(appel),
    );
    const box = creerWifiFreebox(config(fetchImpl));
    await expect(
      box.creerCle({ dureeHeures: 24, libelle: "x" }),
    ).rejects.toThrow(/clé invité/u);
  });

  it("propage une erreur métier de la box", async () => {
    const { fetchImpl } = mock((appel) =>
      appel.url.endsWith("/wifi/custom_key/")
        ? { statut: 400, corps: { success: false, msg: "quota atteint" } }
        : routeurStandard()(appel),
    );
    const box = creerWifiFreebox(config(fetchImpl));
    await expect(
      box.creerCle({ dureeHeures: 24, libelle: "x" }),
    ).rejects.toThrow(/quota atteint/u);
  });
});

describe("wifi Freebox : révocation", () => {
  it("supprime la clé avec le jeton de session", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const box = creerWifiFreebox(config(fetchImpl));
    await box.revoquerCle({ externalId: "7" });
    const suppression = appels.find((a) => a.methode === "DELETE")!;
    expect(suppression.url).toBe(`${BASE}/api/v8/wifi/custom_key/7`);
    expect(suppression.entetes["X-Fbx-App-Auth"]).toBe(JETON);
  });

  it("reste idempotent sur un 404", async () => {
    const { fetchImpl } = mock((appel) =>
      appel.methode === "DELETE"
        ? { statut: 404, corps: { success: false, msg: "introuvable" } }
        : routeurStandard()(appel),
    );
    const box = creerWifiFreebox(config(fetchImpl));
    await expect(box.revoquerCle({ externalId: "7" })).resolves.toBeUndefined();
  });

  it("lève sur une autre erreur", async () => {
    const { fetchImpl } = mock((appel) =>
      appel.methode === "DELETE"
        ? { statut: 500, corps: { success: false, msg: "panne" } }
        : routeurStandard()(appel),
    );
    const box = creerWifiFreebox(config(fetchImpl));
    await expect(box.revoquerCle({ externalId: "7" })).rejects.toThrow(
      ErreurMetier,
    );
  });
});
