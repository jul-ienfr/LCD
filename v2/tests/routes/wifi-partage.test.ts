import { describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  payload: null as null | {
    tenantId: string;
    logementId: string;
    reservationId: string;
    exp: number;
  },
  toutLeTenant: false,
  logements: {
    "log-1": { id: "log-1", code: "V1", nom: "Villa", wifiSsid: "LCD", wifiPassword: "secret" },
  } as Record<string, unknown>,
}));

vi.mock("@/lib/voyageur-token", () => ({
  verifierTokenVoyageur: (token: string) =>
    token === "bon" ? etat.payload : null,
}));
vi.mock("@/domain/guide-voyageur", () => ({
  verifierLienGuide: () => null,
}));
vi.mock("@/lib/server/perimetre", () => ({
  perimetreDeSession: async () => ({
    portee: etat.toutLeTenant ? "tenant" : "restreinte",
    toutLeTenant: etat.toutLeTenant,
    attributions: [],
    niveaux: etat.toutLeTenant ? new Map() : new Map([["log-1", "lecture"]]),
  }),
}));
vi.mock("@/infrastructure/db/repositories/logement-repository", () => ({
  DrizzleLogementRepository: class {
    async trouverParId(_tenantId: string, id: string) {
      return etat.logements[id] ?? null;
    }
  },
}));

import { accesWifi } from "@/lib/server/wifi-partage";

const payload = {
  tenantId: "tenant-1",
  logementId: "log-1",
  reservationId: "resa-1",
  exp: 9_999_999_999,
};

function evenement(token: string | null, session: unknown = null) {
  const url = new URL("http://localhost/api/wifi/log-1/qr");
  if (token) url.searchParams.set("t", token);
  return {
    url,
    cookies: { get: () => undefined },
    locals: { session },
  } as never;
}

describe("accès Wi-Fi — lien voyageur", () => {
  it("accepte un jeton signé pour le bon logement", async () => {
    etat.payload = payload;
    const acces = await accesWifi(evenement("bon"), "log-1");
    expect(acces).not.toBeInstanceOf(Response);
    if (!(acces instanceof Response)) {
      expect(acces.tenantId).toBe("tenant-1");
      expect(acces.logement.id).toBe("log-1");
    }
  });

  it("refuse un jeton invalide ou expiré", async () => {
    etat.payload = payload;
    const acces = await accesWifi(evenement("mauvais"), "log-1");
    expect(acces).toBeInstanceOf(Response);
    expect((acces as Response).status).toBe(404);
  });

  it("refuse un jeton d'un autre logement", async () => {
    etat.payload = payload;
    const acces = await accesWifi(evenement("bon"), "log-2");
    expect((acces as Response).status).toBe(404);
  });
});

describe("accès Wi-Fi — session staff", () => {
  const session = {
    user: { id: "u1", tenantId: "tenant-1", actif: true, role: "hote" },
  };

  it("refuse sans session", async () => {
    const acces = await accesWifi(evenement(null), "log-1");
    expect((acces as Response).status).toBe(401);
  });

  it("refuse un logement hors périmètre", async () => {
    etat.toutLeTenant = false;
    const acces = await accesWifi(evenement(null, session), "log-2");
    expect((acces as Response).status).toBe(404);
  });

  it("accepte un logement du périmètre", async () => {
    etat.toutLeTenant = false;
    const acces = await accesWifi(evenement(null, session), "log-1");
    expect(acces).not.toBeInstanceOf(Response);
  });

  it("accepte tout le parc pour un compte non restreint", async () => {
    etat.toutLeTenant = true;
    const acces = await accesWifi(evenement(null, session), "log-1");
    expect(acces).not.toBeInstanceOf(Response);
  });
});