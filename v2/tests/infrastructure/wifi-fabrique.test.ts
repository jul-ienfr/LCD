/**
 * Tests de la fabrique Wi-Fi invité : sélection par logement, absence de
 * configuration (repli manuel) et erreurs de configuration explicites.
 */
import { describe, expect, it } from "vitest";
import { creerFabriqueWifiInvite } from "@/infrastructure/adapters/wifi-invite";

const FREE = {
  log1: {
    operateur: "free",
    baseUrl: "http://fbx.test",
    appId: "fr.lcd.log1",
    appToken: "secret",
    ssidInvite: "LCD-Guest-log1",
  },
};

const SFR = {
  log3: {
    operateur: "sfr",
    baseUrl: "http://sfr.test",
    adminPassword: "secret",
    ssidInvite: "LCD-Guest-log3",
  },
};

const BOUYGUES = {
  log4: {
    operateur: "bouygues",
    baseUrl: "https://bbox.test",
    adminPassword: "secret",
    ssidInvite: "LCD-Guest-log4",
  },
};

const ORANGE = {
  log2: {
    operateur: "orange",
    baseUrl: "http://lbx.test",
    adminPassword: "secret",
    ssidInvite: "LCD-Guest-log2",
  },
};

describe("fabrique Wi-Fi invité", () => {
  it("rend null sans configuration", () => {
    expect(creerFabriqueWifiInvite(undefined).pourLogement("log1")).toBeNull();
    expect(creerFabriqueWifiInvite("").pourLogement("log1")).toBeNull();
  });

  it("rend null pour un logement non configuré", () => {
    const fabrique = creerFabriqueWifiInvite(JSON.stringify(FREE));
    expect(fabrique.pourLogement("log9")).toBeNull();
  });

  it("rend null si l'entrée n'a pas de baseUrl", () => {
    const fabrique = creerFabriqueWifiInvite(
      JSON.stringify({ log1: { operateur: "free" } }),
    );
    expect(fabrique.pourLogement("log1")).toBeNull();
  });

  it("construit l'adapter Freebox", () => {
    const fabrique = creerFabriqueWifiInvite(JSON.stringify(FREE));
    expect(fabrique.pourLogement("log1")?.nom).toBe("Freebox");
  });

  it("construit l'adapter Livebox", () => {
    const fabrique = creerFabriqueWifiInvite(JSON.stringify(ORANGE));
    expect(fabrique.pourLogement("log2")?.nom).toBe("Livebox");
  });

  it("refuse un JSON invalide", () => {
    const fabrique = creerFabriqueWifiInvite("{pas du json");
    expect(() => fabrique.pourLogement("log1")).toThrow(/JSON valide/u);
  });

  it("refuse une configuration qui n'est pas un objet", () => {
    const fabrique = creerFabriqueWifiInvite("[]");
    expect(() => fabrique.pourLogement("log1")).toThrow(/objet/u);
  });

  it("construit l'adapter SFR", () => {
    const fabrique = creerFabriqueWifiInvite(JSON.stringify(SFR));
    expect(fabrique.pourLogement("log3")?.nom).toBe("SFR Box");
  });

  it("construit l'adapter Bbox (Bouygues)", () => {
    const fabrique = creerFabriqueWifiInvite(JSON.stringify(BOUYGUES));
    expect(fabrique.pourLogement("log4")?.nom).toBe("Bbox");
  });

  it("refuse un opérateur inconnu", () => {
    const fabrique = creerFabriqueWifiInvite(
      JSON.stringify({
        log1: { operateur: "numericable", baseUrl: "http://box.test" },
      }),
    );
    expect(() => fabrique.pourLogement("log1")).toThrow(/opérateur inconnu/u);
  });
});
