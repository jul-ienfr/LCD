/**
 * Adapter Bbox (Bouygues) : session cookie, jeton d'écriture `btoken`,
 * SSID/phrase secrète du réseau invité et activation/coupure.
 */
import { describe, expect, it } from "vitest";
import { creerWifiBouygues } from "@/infrastructure/adapters/wifi-invite/bouygues";
import { ErreurMetier } from "@/domain/erreurs";

const BASE = "https://bbox.test";
const BTOKEN = "btoken-123";

interface Appel {
  url: string;
  methode: string;
  entetes: Record<string, string>;
  corps: string;
}

type Routeur = (
  appel: Appel,
) => { statut?: number; corps: unknown; entetes?: Record<string, string> };

function mock(routeur: Routeur) {
  const appels: Appel[] = [];
  const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const appel = {
      url: String(url),
      methode: init?.method ?? "GET",
      entetes: (init?.headers ?? {}) as Record<string, string>,
      corps: init?.body ? String(init.body) : "",
    };
    appels.push(appel);
    const { statut = 200, corps, entetes = {} } = routeur(appel);
    return new Response(corps === undefined ? "" : JSON.stringify(corps), {
      status: statut,
      headers: { "content-type": "application/json", ...entetes },
    });
  }) as typeof fetch;
  return { fetchImpl, appels };
}

function routeurStandard(): Routeur {
  return (appel) => {
    if (appel.url.endsWith("/api/v1/login") && appel.methode === "PUT") {
      return {
        corps: {},
        entetes: { "set-cookie": "BBOXID=session-1; Path=/; Secure" },
      };
    }
    if (appel.url.endsWith("/api/v1/device/token")) {
      return {
        corps: [
          {
            device: {
              token: BTOKEN,
              expires: "2026-12-01T11:00:00.000Z",
            },
          },
        ],
      };
    }
    if (appel.url.includes("/api/v1/wireless/24")) {
      if (appel.methode === "GET") {
        return {
          corps: {
            wireless: {
              ssid: "Maison",
              security: { passphrase: "CleMaison" },
            },
          },
        };
      }
      return { corps: {} };
    }
    if (appel.url.includes("/api/v1/wireless/5")) {
      if (appel.methode === "GET") {
        return {
          corps: {
            wireless: { ssid: "Maison", security: { passphrase: "CleMaison" } },
          },
        };
      }
      return { corps: {} };
    }
    if (appel.url.includes("/api/v1/wireless/guest")) {
      if (appel.methode === "GET") {
        return {
          corps: {
            guest24: { SSID: "LCD-Guest-log2", passphrase: "ancienne-cle" },
            guest5: { SSID: "LCD-Guest-log2", passphrase: "ancienne-cle" },
          },
        };
      }
      return { corps: {} };
    }
    if (appel.url.includes("/api/v1/wireless/guestenable")) {
      return { corps: { enable: 1 } };
    }
    return { statut: 404, corps: { message: "route inconnue" } };
  };
}

function config(fetchImpl: typeof fetch) {
  return {
    operateur: "bouygues" as const,
    baseUrl: BASE,
    adminPassword: "MotDePasse-Bbox",
    ssidInvite: "LCD-Guest-log2",
    fetchImpl,
    maintenant: () => new Date("2026-12-01T10:00:00.000Z"),
  };
}

describe("wifi Bbox : disponibilité", () => {
  it("se connecte et garde le cookie de session", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const port = creerWifiBouygues(config(fetchImpl));
    expect(await port.estDisponible()).toBe(true);
    const login = appels.find((appel) => appel.url.endsWith("/login"));
    expect(login?.methode).toBe("PUT");
    expect(Object.fromEntries(new URLSearchParams(login!.corps))).toMatchObject({
      password: "MotDePasse-Bbox",
      remember: "1",
    });
  });

  it("est indisponible sans mot de passe", async () => {
    const { fetchImpl } = mock(routeurStandard());
    expect(
      await creerWifiBouygues({ ...config(fetchImpl), adminPassword: "" })
        .estDisponible(),
    ).toBe(false);
  });

  it("refuse un mot de passe erroné", async () => {
    const { fetchImpl } = mock(() => ({
      statut: 401,
      corps: { message: "mot de passe invalide" },
    }));
    await expect(
      creerWifiBouygues(config(fetchImpl)).creerCle({
        dureeHeures: 24,
        libelle: "x",
      }),
    ).rejects.toBeInstanceOf(ErreurMetier);
  });
});

describe("wifi Bbox : variantes de firmware", () => {
  it("essaie POST /login quand PUT est refusé (405)", async () => {
    let putLogin = 0;
    const { fetchImpl, appels } = mock((appel) => {
      if (appel.url.endsWith("/login") && appel.methode === "PUT") {
        putLogin += 1;
        return { statut: 405, corps: { message: "méthode refusée" } };
      }
      if (appel.url.endsWith("/login") && appel.methode === "POST") {
        return {
          corps: {},
          entetes: { "set-cookie": "BBOXID=session-1; Path=/; Secure" },
        };
      }
      if (appel.url.endsWith("/api/v1/device/token")) {
        return {
          corps: [
            { device: { token: BTOKEN, expires: "2026-12-01T11:00:00.000Z" } },
          ],
        };
      }
      if (appel.url.includes("/wireless/guest")) {
        return { corps: { guest24: { SSID: "X", passphrase: "y" } } };
      }
      return { statut: 404, corps: { message: "absent" } };
    });
    expect(await creerWifiBouygues(config(fetchImpl)).estDisponible()).toBe(true);
    expect(putLogin).toBe(1);
    expect(
      appels.some((a) => a.url.endsWith("/login") && a.methode === "POST"),
    ).toBe(true);
  });

  it("est indisponible si le réseau invité n'est pas exposé", async () => {
    const { fetchImpl } = mock((appel) => {
      if (appel.url.endsWith("/login")) {
        return {
          corps: {},
          entetes: { "set-cookie": "BBOXID=session-1; Path=/; Secure" },
        };
      }
      return { statut: 404, corps: { message: "absent" } };
    });
    expect(await creerWifiBouygues(config(fetchImpl)).estDisponible()).toBe(false);
  });
});

describe("wifi Bbox : clé invité", () => {
  it("envoie le cookie puis le jeton d'écriture", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const cle = await creerWifiBouygues(config(fetchImpl)).creerCle({
      dureeHeures: 24,
      libelle: "RES-2",
    });
    expect(cle.ssid).toBe("LCD-Guest-log2");
    expect(cle.cle).toHaveLength(12);
    expect(cle.expireLe).toBe("2026-12-02T10:00:00.000Z");

    const jeton = appels.find((appel) => appel.url.includes("/device/token"));
    expect(jeton?.entetes.cookie).toContain("BBOXID=session-1");

    const ecritures = appels.filter(
      (appel) => appel.methode === "PUT" && !appel.url.endsWith("/login"),
    );
    expect(ecritures.every((appel) => appel.url.includes(`btoken=${BTOKEN}`))).toBe(
      true,
    );
    const changements = ecritures
      .filter((appel) => appel.url.includes("/wireless/guest?"))
      .map((appel) => Object.fromEntries(new URLSearchParams(appel.corps)));
    expect(changements[0]).toMatchObject({ passphrase: cle.cle });
    expect(changements[1]).toMatchObject({ ssid: "LCD-Guest-log2" });
  });

  it("active puis coupe le réseau invité à la révocation", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const port = creerWifiBouygues(config(fetchImpl));
    await port.creerCle({ dureeHeures: 24, libelle: "RES-2" });
    await port.revoquerCle({ externalId: "guest" });
    const coupures = appels
      .filter((appel) => appel.url.includes("/wireless/guestenable"))
      .map((appel) => Object.fromEntries(new URLSearchParams(appel.corps)));
    expect(coupures).toContainEqual({ enable: "1" });
    expect(coupures).toContainEqual({ enable: "0" });
  });
});

describe("wifi Bbox : réseau principal", () => {
  it("lit le SSID et la clé de la bande 2,4 GHz", async () => {
    const { fetchImpl } = mock(routeurStandard());
    const valeurs = await creerWifiBouygues(config(fetchImpl)).lireReseauPrincipal();
    expect(valeurs).toEqual({ ssid: "Maison", cle: "CleMaison" });
  });

  it("écrit ssid et wpaKey sur les bandes présentes", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const valeurs = await creerWifiBouygues(config(fetchImpl)).changerReseauPrincipal({
      ssid: "Nouveau",
      cle: "NouvelleCle123",
    });
    expect(valeurs).toEqual({ ssid: "Nouveau", cle: "NouvelleCle123" });
    const ecritures = appels
      .filter(
        (appel) =>
          appel.methode === "PUT" && /\/wireless\/(24|5|6)/.test(appel.url),
      )
      .map((appel) => ({
        url: appel.url.replace(/\?btoken=.*/, ""),
        champs: Object.fromEntries(new URLSearchParams(appel.corps)),
      }));
    expect(ecritures).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          url: expect.stringContaining("/wireless/24"),
          champs: { ssid: "Nouveau", wpaKey: "NouvelleCle123" },
        }),
        expect.objectContaining({
          url: expect.stringContaining("/wireless/5"),
          champs: { ssid: "Nouveau", wpaKey: "NouvelleCle123" },
        }),
      ]),
    );
  });
});
