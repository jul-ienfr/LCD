/**
 * Tests de l'adapter Livebox : contexte JSON-RPC, découverte de l'interface
 * invitée, pose de la clé et activation/désactivation du réseau invité.
 */
import { describe, expect, it } from "vitest";
import { creerWifiLivebox } from "@/infrastructure/adapters/wifi-invite/livebox";

const BASE = "http://lbx.test";
const MOT_DE_PASSE = "admin-secret";

interface AppelWs {
  service: string;
  methode: string;
  parametres: Record<string, unknown>;
  contexte?: string;
}

type Routeur = (appel: AppelWs) => { statut?: number; corps: unknown };
type RouteurPartiel = (
  appel: AppelWs,
) => { statut?: number; corps: unknown } | undefined;

function mock(routeur: Routeur) {
  const appels: AppelWs[] = [];
  const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
    expect(String(url)).toBe(`${BASE}/ws`);
    const corps = JSON.parse(String(init?.body)) as {
      service: string;
      method: string;
      parameters: Record<string, unknown>;
    };
    const entetes = (init?.headers ?? {}) as Record<string, string>;
    const appel: AppelWs = {
      service: corps.service,
      methode: corps.method,
      parametres: corps.parameters,
      contexte: entetes["X-Context"],
    };
    appels.push(appel);
    const { statut = 200, corps: reponse } = routeur(appel);
    return new Response(JSON.stringify(reponse), {
      status: statut,
      headers: { "Content-Type": "application/json" },
    });
  }) as typeof fetch;
  return { fetchImpl, appels };
}

function routeurStandard(extra?: RouteurPartiel): Routeur {
  return (appel) => {
    const special = extra?.(appel);
    if (special) return special;
    if (appel.service === "sah.Device.Information") {
      return { corps: { status: 0, data: { contextID: "ctx-1" } } };
    }
    if (appel.service === "NeMo.Intf.guest") {
      return {
        corps: { status: 0, data: { wlanvap: { vap2g0guest: {} } } },
      };
    }
    if (appel.service === "NeMo.Intf.lan") {
      return { corps: { status: 0, data: {} } };
    }
    if (appel.service === "NMC.Guest") {
      return { corps: { status: 0, data: {} } };
    }
    return { corps: { status: 1, errors: [{ description: "inconnu" }] } };
  };
}

function config(fetchImpl: typeof fetch) {
  return {
    operateur: "orange" as const,
    baseUrl: BASE,
    adminPassword: MOT_DE_PASSE,
    ssidInvite: "LCD-Guest-log1",
    fetchImpl,
    maintenant: () => new Date("2026-12-01T10:00:00.000Z"),
  };
}

describe("wifi Livebox : disponibilité", () => {
  it("est indisponible sans mot de passe", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const box = creerWifiLivebox({
      operateur: "orange",
      baseUrl: BASE,
      fetchImpl,
    });
    expect(await box.estDisponible()).toBe(false);
    expect(appels).toHaveLength(0);
  });

  it("ouvre un contexte une seule fois", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const box = creerWifiLivebox(config(fetchImpl));
    expect(await box.estDisponible()).toBe(true);
    expect(await box.estDisponible()).toBe(true);
    expect(
      appels.filter((a) => a.service === "sah.Device.Information"),
    ).toHaveLength(1);
  });

  it("est indisponible si la box refuse le contexte", async () => {
    const { fetchImpl } = mock(() => ({ corps: { status: 0, data: {} } }));
    const box = creerWifiLivebox(config(fetchImpl));
    expect(await box.estDisponible()).toBe(false);
  });

  it("transmet le mot de passe et l'utilisateur admin", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const box = creerWifiLivebox(config(fetchImpl));
    await box.estDisponible();
    expect(appels[0]).toMatchObject({
      service: "sah.Device.Information",
      parametres: {
        username: "admin",
        password: MOT_DE_PASSE,
      },
    });
  });
});

describe("wifi Livebox : capacités selon le modèle", () => {
  it("est indisponible si le service invité n'est pas exposé", async () => {
    const { fetchImpl } = mock(
      routeurStandard((appel) =>
        appel.service === "NMC.Guest"
          ? { corps: { status: 1, errors: [{ description: "absent" }] } }
          : undefined,
      ),
    );
    expect(await creerWifiLivebox(config(fetchImpl)).estDisponible()).toBe(false);
  });
});

describe("wifi Livebox : création de clé", () => {
  it("pose une clé sur l'interface invitée puis active le réseau", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const box = creerWifiLivebox(config(fetchImpl));
    const cle = await box.creerCle({
      dureeHeures: 76,
      libelle: "Résa Test",
    });

    expect(cle.externalId).toBe("guest");
    expect(cle.ssid).toBe("LCD-Guest-log1");
    expect(cle.expireLe).toBe("2026-12-04T14:00:00.000Z");
    expect(cle.cle).toMatch(/^[A-HJ-NP-Za-km-z2-9]{12}$/u);

    const ecriture = appels.find((a) => a.service === "NeMo.Intf.lan")!;
    expect(ecriture.contexte).toBe("ctx-1");
    const mibs = ecriture.parametres.mibs as {
      wlanvap: Record<string, { Security: Record<string, string> }>;
    };
    expect(mibs.wlanvap.vap2g0guest!.Security.KeyPassPhrase).toBe(cle.cle);
    expect(mibs.wlanvap.vap2g0guest!.Security.ModeEnabled).toBe(
      "WPA2-WPA3-Personal",
    );

    const activation = appels.find((a) => a.service === "NMC.Guest")!;
    expect(activation.parametres).toEqual({ Enable: true });
  });

  it("refuse de créer sans SSID configuré", async () => {
    const { fetchImpl } = mock(routeurStandard());
    const box = creerWifiLivebox({ ...config(fetchImpl), ssidInvite: undefined });
    await expect(
      box.creerCle({ dureeHeures: 24, libelle: "x" }),
    ).rejects.toThrow(/SSID/u);
  });

  it("retombe sur une interface connue si le bridge guest ne répond pas", async () => {
    const { fetchImpl, appels } = mock(
      routeurStandard((appel) => {
        if (appel.service === "NeMo.Intf.guest") {
          return { corps: { status: 1, errors: [{ description: "absent" }] } };
        }
        if (appel.service === "NeMo.Intf.vap2g0guest") {
          return { corps: { status: 0, data: { wlanvap: {} } } };
        }
        return undefined;
      }),
    );
    const box = creerWifiLivebox(config(fetchImpl));
    await box.creerCle({ dureeHeures: 24, libelle: "x" });
    const ecriture = appels.find((a) => a.service === "NeMo.Intf.lan")!;
    const mibs = ecriture.parametres.mibs as {
      wlanvap: Record<string, unknown>;
    };
    expect(Object.keys(mibs.wlanvap)).toEqual(["vap2g0guest"]);
  });

  it("lève si aucune interface invitée n'existe", async () => {
    const { fetchImpl } = mock(
      routeurStandard((appel) =>
        appel.service.startsWith("NeMo.Intf.")
          ? { corps: { status: 1, errors: [{ description: "absent" }] } }
          : undefined,
      ),
    );
    const box = creerWifiLivebox(config(fetchImpl));
    await expect(
      box.creerCle({ dureeHeures: 24, libelle: "x" }),
    ).rejects.toThrow(/interface Wi-Fi invité/u);
  });

  it("propage le détail d'erreur de la box", async () => {
    const { fetchImpl } = mock(() => ({
      corps: { status: 1, errors: [{ description: "jeton invalide" }] },
    }));
    const box = creerWifiLivebox(config(fetchImpl));
    await expect(
      box.creerCle({ dureeHeures: 24, libelle: "x" }),
    ).rejects.toThrow(/jeton invalide/u);
  });
});

describe("wifi Livebox : révocation", () => {
  it("désactive le réseau invité", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const box = creerWifiLivebox(config(fetchImpl));
    await box.revoquerCle({ externalId: "guest" });
    const desactivation = appels.find((a) => a.service === "NMC.Guest")!;
    expect(desactivation.parametres).toEqual({ Enable: false });
  });
});
