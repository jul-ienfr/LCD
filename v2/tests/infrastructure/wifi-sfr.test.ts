/**
 * Adapter SFR : authentification neufbox (HMAC-SHA256 du SHA-256 hexadécimal),
 * configuration du réseau invité et révocation par `guest.disable`.
 */
import { createHash, createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import { creerWifiSfr } from "@/infrastructure/adapters/wifi-invite/sfr";
import { ErreurMetier } from "@/domain/erreurs";

const BASE = "http://sfr.test";
const JETON = "jeton-provisoire";
const SESSION = "session-valide";

interface Appel {
  url: string;
  methode: string;
  corps: string;
}

type Routeur = (appel: Appel) => string | { statut: number; xml: string };

function mock(routeur: Routeur) {
  const appels: Appel[] = [];
  const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const appel = {
      url: String(url),
      methode: init?.method ?? "GET",
      corps: init?.body ? String(init.body) : "",
    };
    appels.push(appel);
    const resultat = routeur(appel);
    const xml = typeof resultat === "string" ? resultat : resultat.xml;
    return new Response(xml, {
      status: typeof resultat === "string" ? 200 : resultat.statut,
      headers: { "Content-Type": "text/xml" },
    });
  }) as typeof fetch;
  return { fetchImpl, appels };
}

function routeurStandard(): Routeur {
  return (appel) => {
    const methode = new URL(appel.url).searchParams.get("method");
    if (methode === "auth.getToken") {
      return `<rsp stat="ok"><auth token="${JETON}" method="passwd"/></rsp>`;
    }
    if (methode === "auth.checkToken") {
      return `<rsp stat="ok"><auth token="${SESSION}"/></rsp>`;
    }
    if (methode === "wlan.getInfo" || methode === "wlan5.getInfo") {
      const suffixe = methode === "wlan5.getInfo" ? "5" : "";
      return `<rsp stat="ok"><${methode.split(".")[0]}><wl0 ssid="Maison${suffixe}" wpakey="CleMaison${suffixe}"/></${methode.split(".")[0]}></rsp>`;
    }
    if (methode?.startsWith("guest.") || methode?.startsWith("wlan.") || methode?.startsWith("wlan5.")) {
      return `<rsp stat="ok"></rsp>`;
    }
    return { statut: 500, xml: `<rsp stat="fail"><err code="500" msg="inconnue"/></rsp>` };
  };
}

function config(fetchImpl: typeof fetch) {
  return {
    operateur: "sfr" as const,
    baseUrl: BASE,
    adminUser: "admin",
    adminPassword: "MotDePasse-SFR",
    ssidInvite: "LCD-Guest-log1",
    fetchImpl,
    maintenant: () => new Date("2026-12-01T10:00:00.000Z"),
  };
}

describe("wifi SFR : disponibilité", () => {
  it("s'authentifie avec les identifiants configurés", async () => {
    const { fetchImpl } = mock(routeurStandard());
    expect(await creerWifiSfr(config(fetchImpl)).estDisponible()).toBe(true);
  });

  it("est indisponible sans mot de passe", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const sansMotDePasse = { ...config(fetchImpl), adminPassword: "" };
    expect(await creerWifiSfr(sansMotDePasse).estDisponible()).toBe(false);
    expect(appels).toHaveLength(0);
  });

  it("est indisponible si la box exige le bouton physique", async () => {
    const { fetchImpl } = mock(
      () => `<rsp stat="ok"><auth token="${JETON}" method="button"/></rsp>`,
    );
    expect(await creerWifiSfr(config(fetchImpl)).estDisponible()).toBe(false);
  });

  it("refuse des identifiants erronés", async () => {
    const { fetchImpl } = mock((appel) => {
      const methode = new URL(appel.url).searchParams.get("method");
      if (methode === "auth.getToken") {
        return `<rsp stat="ok"><auth token="${JETON}" method="passwd"/></rsp>`;
      }
      return `<rsp stat="fail"><err code="401" msg="authentification refusée"/></rsp>`;
    });
    await expect(
      creerWifiSfr(config(fetchImpl)).creerCle({ dureeHeures: 24, libelle: "x" }),
    ).rejects.toBeInstanceOf(ErreurMetier);
  });
});

describe("wifi SFR : clé invité", () => {
  it("calcule le hash du protocole neufbox", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const cle = await creerWifiSfr(config(fetchImpl)).creerCle({
      dureeHeures: 24,
      libelle: "RES-1",
    });
    expect(cle.ssid).toBe("LCD-Guest-log1");
    expect(cle.cle).toHaveLength(12);
    expect(cle.expireLe).toBe("2026-12-02T10:00:00.000Z");

    const check = appels.find((appel) =>
      appel.url.includes("auth.checkToken"),
    );
    const hash = new URL(check!.url).searchParams.get("hash");
    const sha = (valeur: string) =>
      createHash("sha256").update(valeur).digest("hex");
    const attendu =
      createHmac("sha256", JETON).update(sha("admin")).digest("hex") +
      createHmac("sha256", JETON).update(sha("MotDePasse-SFR")).digest("hex");
    expect(hash).toBe(attendu);
  });

  it("pose le SSID, la clé puis active le réseau invité", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const cle = await creerWifiSfr(config(fetchImpl)).creerCle({
      dureeHeures: 24,
      libelle: "RES-1",
    });
    const postes = appels
      .filter((appel) => appel.methode === "POST")
      .map((appel) => ({
        methode: new URL(appel.url).searchParams.get("method"),
        champs: Object.fromEntries(new URLSearchParams(appel.corps)),
      }));
    expect(postes.map((p) => p.methode)).toEqual([
      "guest.setSsid",
      "guest.setWpakey",
      "guest.enable",
    ]);
    expect(postes[0]?.champs).toMatchObject({ ssid: "LCD-Guest-log1" });
    expect(postes[1]?.champs).toMatchObject({ wpakey: cle.cle });
    const activation = appels.find(
      (appel) =>
        appel.methode === "POST" &&
        new URL(appel.url).searchParams.get("method") === "guest.enable",
    );
    expect(
      new URL(activation!.url).searchParams.get("token"),
    ).toBe(SESSION);
  });

  it("révoque en coupant le réseau invité", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const port = creerWifiSfr(config(fetchImpl));
    await port.creerCle({ dureeHeures: 24, libelle: "RES-1" });
    await port.revoquerCle({ externalId: "guest" });
    expect(
      appels.some(
        (appel) =>
          new URL(appel.url).searchParams.get("method") === "guest.disable",
      ),
    ).toBe(true);
  });
});

describe("wifi SFR : réseau principal (neufbox)", () => {
  it("lit le SSID et la clé du wl0", async () => {
    const { fetchImpl } = mock(routeurStandard());
    const valeurs = await creerWifiSfr(config(fetchImpl)).lireReseauPrincipal();
    expect(valeurs).toEqual({ ssid: "Maison", cle: "CleMaison" });
  });

  it("applique SSID et clé sur 2,4 et 5 GHz", async () => {
    const { fetchImpl, appels } = mock(routeurStandard());
    const valeurs = await creerWifiSfr(config(fetchImpl)).changerReseauPrincipal({
      ssid: "Nouveau",
      cle: "NouvelleCle123",
    });
    expect(valeurs).toEqual({ ssid: "Nouveau", cle: "NouvelleCle123" });
    const methodes = appels
      .filter((appel) => appel.methode === "POST")
      .map((appel) => new URL(appel.url).searchParams.get("method"));
    expect(methodes).toEqual(
      expect.arrayContaining([
        "wlan.setWl0Ssid",
        "wlan.setWl0Wpakey",
        "wlan5.setWl0Ssid",
        "wlan5.setWl0Wpakey",
      ]),
    );
  });
});
