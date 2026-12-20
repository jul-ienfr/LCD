/**
 * Adapter SFR, variante NB6VAC : la box ne sert pas l'API neufbox mais des
 * formulaires HTML. On vérifie la bascule automatique, l'authentification par
 * challenge et la soumission des deux formulaires invités.
 */
import { describe, expect, it } from "vitest";
import { creerWifiSfr, extraireFormulaire } from "@/infrastructure/adapters/wifi-invite/sfr";

const BASE = "http://sfr-nb6vac.test";
const CHALLENGE = "abc123def456";

interface Appel {
  url: string;
  methode: string;
  corps: string;
  entetes: Record<string, string>;
}

function reponse(
  corps: string,
  options: { statut?: number; url?: string; entetes?: Record<string, string> } = {},
): Response {
  const r = new Response(corps, {
    status: options.statut ?? 200,
    headers: options.entetes ?? {},
  });
  if (options.url) Object.defineProperty(r, "url", { value: options.url });
  return r;
}

function htmlConfig(): string {
  return `<html><body>
  <form id="form_access_point_config" action="/wifi/config" method="post">
    <input type="hidden" name="csrf" value="csrf-config" />
    <input type="checkbox" name="guest_active" value="on" checked />
    <input type="text" name="guest_ssid" value="Ancien-Guest" />
    <select name="guest_schedule">
      <option value="0" selected>illimité</option>
      <option value="7">7 jours</option>
    </select>
    <input type="submit" name="guest_post" value="Appliquer" />
    <input type="text" name="ap_ssid" value="Maison" />
    <input type="text" name="ap_ssid_ac" value="Maison5" />
    <input type="submit" name="ap_post" value="Appliquer" />
    <input type="submit" name="ac_post" value="Appliquer" />
  </form>
  </body></html>`;
}

function htmlSecurite(): string {
  return `<html><body>
  <form id="form_wlan_guest_encryption" action="/wifi/security" method="post">
    <input type="hidden" name="csrf" value="csrf-secu" />
    <input type="password" name="wlan_guest_wpakey" value="" />
    <button type="submit" name="submit_guest" value="Enregistrer">OK</button>
  </form>
  <form id="form_wlan_encryption" action="/wifi/security" method="post">
    <input type="password" name="wlan_wpakey" value="CleMaison" />
    <input type="submit" name="submit_ap" value="OK" />
  </form>
  <form id="form_wlan_ac_encryption" action="/wifi/security" method="post">
    <input type="password" name="wlan_ac_wpakey" value="CleMaison5" />
    <input type="submit" name="submit_ac" value="OK" />
  </form>
  </body></html>`;
}

function mock() {
  const appels: Appel[] = [];
  const fetchImpl = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const appel: Appel = {
      url: String(url),
      methode: init?.method ?? "GET",
      corps: init?.body ? String(init.body) : "",
      entetes: (init?.headers ?? {}) as Record<string, string>,
    };
    appels.push(appel);
    const cible = new URL(appel.url);

    // Variante neufbox absente : la box rend du HTML, pas du XML.
    if (cible.pathname.endsWith("/api/1.0/")) {
      return reponse("<html>interface web</html>");
    }
    if (cible.pathname === "/login" && appel.methode === "POST") {
      const champs = Object.fromEntries(new URLSearchParams(appel.corps));
      if (champs.action === "challenge") {
        return reponse(`<rsp stat="ok"><challenge>${CHALLENGE}</challenge></rsp>`, {
          entetes: { "set-cookie": "sid=abc; Path=/" },
        });
      }
      return reponse("", { url: `${BASE}/maintenance/admin` });
    }
    if (cible.pathname === "/wifi/config" && appel.methode === "GET") {
      return reponse(htmlConfig());
    }
    if (cible.pathname === "/wifi/security" && appel.methode === "GET") {
      return reponse(htmlSecurite());
    }
    if (cible.pathname === "/wifi/config" && appel.methode === "POST") {
      return reponse("", { url: `${BASE}/wifi/config` });
    }
    if (cible.pathname === "/wifi/security" && appel.methode === "POST") {
      return reponse("", { url: `${BASE}/wifi/security` });
    }
    return reponse("inconnu", { statut: 404 });
  }) as typeof fetch;
  return { fetchImpl, appels };
}

function config(fetchImpl: typeof fetch) {
  return {
    operateur: "sfr" as const,
    baseUrl: BASE,
    adminUser: "admin",
    adminPassword: "MotDePasse-SFR",
    ssidInvite: "LCD-Guest-log3",
    variante: "auto" as const,
    fetchImpl,
    maintenant: () => new Date("2026-12-01T10:00:00.000Z"),
  };
}

describe("extraction de formulaire SFR", () => {
  it("reconstruit champs, cases, sélecteurs et boutons", () => {
    const f = extraireFormulaire(htmlConfig(), "form_access_point_config");
    expect(f?.champs).toMatchObject({
      csrf: "csrf-config",
      guest_active: "on",
      guest_ssid: "Ancien-Guest",
      guest_schedule: "0",
    });
    expect(f?.cases.has("guest_active")).toBe(true);
    expect(f?.boutons.guest_post).toBe("Appliquer");
  });
});

describe("wifi SFR NB6VAC : bascule automatique", () => {
  it("essaie neufbox puis bascule sur les formulaires", async () => {
    const { fetchImpl, appels } = mock();
    const cle = await creerWifiSfr(config(fetchImpl)).creerCle({
      dureeHeures: 24,
      libelle: "RES-3",
    });
    expect(cle.ssid).toBe("LCD-Guest-log3");
    expect(cle.cle).toHaveLength(12);
    // La sonde FGW (nonce public) passe d'abord ; elle ne répond pas ici,
    // donc l'adapter bascule sur neufbox puis sur les formulaires.
    expect(appels[0]?.url).toContain("/ss-json/fgw.nonce.json");
    expect(appels.some((appel) => appel.url.includes("/api/1.0/"))).toBe(true);

    const configPost = appels.find(
      (appel) => appel.url.endsWith("/wifi/config") && appel.methode === "POST",
    );
    const champsConfig = Object.fromEntries(
      new URLSearchParams(configPost!.corps),
    );
    expect(champsConfig).toMatchObject({
      guest_active: "on",
      guest_ssid: "LCD-Guest-log3",
      guest_schedule: "0",
      guest_post: "Appliquer",
      csrf: "csrf-config",
    });

    const securitePost = appels.find(
      (appel) => appel.url.endsWith("/wifi/security") && appel.methode === "POST",
    );
    const champsSecurite = Object.fromEntries(
      new URLSearchParams(securitePost!.corps),
    );
    expect(champsSecurite).toMatchObject({
      wlan_guest_wpakey: cle.cle,
      submit_guest: "Enregistrer",
    });
  });

  it("force la variante web sans interroger l'API neufbox", async () => {
    const { fetchImpl, appels } = mock();
    const port = creerWifiSfr({ ...config(fetchImpl), variante: "nb6vac" });
    await port.creerCle({ dureeHeures: 24, libelle: "RES-3" });
    expect(appels.some((appel) => appel.url.includes("/api/1.0/"))).toBe(false);
  });

  it("coupe le réseau invité à la révocation", async () => {
    const { fetchImpl, appels } = mock();
    const port = creerWifiSfr({ ...config(fetchImpl), variante: "nb6vac" });
    await port.revoquerCle({ externalId: "guest" });
    const configPost = appels.find(
      (appel) => appel.url.endsWith("/wifi/config") && appel.methode === "POST",
    );
    const champs = Object.fromEntries(new URLSearchParams(configPost!.corps));
    expect(champs.guest_active).toBeUndefined();
    expect(champs.guest_post).toBe("Appliquer");
  });
});


describe("wifi SFR NB6VAC : réseau principal", () => {
  it("lit le SSID principal du formulaire", async () => {
    const { fetchImpl } = mock();
    const valeurs = await creerWifiSfr({
      ...config(fetchImpl),
      variante: "nb6vac",
    }).lireReseauPrincipal();
    expect(valeurs).toEqual({ ssid: "Maison", cle: "CleMaison" });
  });

  it("applique SSID et clé sur les deux radios", async () => {
    const { fetchImpl, appels } = mock();
    await creerWifiSfr({
      ...config(fetchImpl),
      variante: "nb6vac",
    }).changerReseauPrincipal({ ssid: "Nouveau", cle: "NouvelleCle123" });

    const configPost = appels.find(
      (appel) => appel.url.endsWith("/wifi/config") && appel.methode === "POST",
    );
    const champsConfig = Object.fromEntries(
      new URLSearchParams(configPost!.corps),
    );
    expect(champsConfig).toMatchObject({ ap_ssid: "Nouveau" });
    expect(champsConfig.ap_post).toBe("Appliquer");

    const secuPosts = appels.filter(
      (appel) =>
        appel.url.endsWith("/wifi/security") && appel.methode === "POST",
    );
    const champsSecu = secuPosts.map((appel) =>
      Object.fromEntries(new URLSearchParams(appel.corps)),
    );
    expect(champsSecu).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ wlan_wpakey: "NouvelleCle123" }),
        expect.objectContaining({ wlan_ac_wpakey: "NouvelleCle123" }),
      ]),
    );
  });
});
