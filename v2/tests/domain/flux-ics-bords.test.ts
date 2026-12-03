import { describe, expect, it } from "vitest";
import {
  calculerProchainEssai,
  fluxEnRetard,
  urlIcsValide,
  type FluxIcs,
} from "@/domain/flux-ics";

function flux(partial: Partial<FluxIcs> = {}): FluxIcs {
  return {
    id: "f1",
    tenantId: "t1",
    logementId: "l1",
    canalId: null,
    libelle: "Airbnb",
    url: "https://example.com/calendar.ics",
    actif: true,
    intervalleMinutes: 5,
    derniereSync: null,
    derniereTentative: null,
    prochainEssai: null,
    dernierStatut: null,
    dernierMessage: null,
    echecsConsecutifs: 0,
    videsConsecutifs: 0,
    etag: null,
    derniereModification: null,
    empreinte: null,
    createdAt: new Date("2026-10-25T10:00:00.000Z"),
    updatedAt: new Date("2026-10-25T10:00:00.000Z"),
    ...partial,
  };
}

describe("urlIcsValide — bords", () => {
  it("refuse une URL vide ou trop longue", () => {
    expect(urlIcsValide("")).toBe(false);
    expect(urlIcsValide(`https://example.com/${"a".repeat(2_001)}`)).toBe(
      false,
    );
  });

  it("refuse les hôtes sans point et les plages IPv6 privées", () => {
    expect(urlIcsValide("https://intranet/calendar.ics")).toBe(false);
    expect(urlIcsValide("https://[fe80::1]/calendar.ics")).toBe(false);
    expect(urlIcsValide("https://[::ffff:127.0.0.1]/calendar.ics")).toBe(
      false,
    );
  });
});

describe("fluxEnRetard — bords", () => {
  it("ne signale jamais un flux inactif", () => {
    expect(
      fluxEnRetard(flux({ actif: false }), new Date("2026-10-25T12:00:00.000Z")),
    ).toBe(false);
  });

  it("se réfère à la création quand aucune tentative n'a eu lieu", () => {
    expect(
      fluxEnRetard(
        flux({ derniereTentative: null }),
        new Date("2026-10-25T10:16:00.000Z"),
      ),
    ).toBe(true);
  });

  it("se réfère à la dernière tentative quand elle existe", () => {
    expect(
      fluxEnRetard(
        flux({ derniereTentative: new Date("2026-10-25T10:00:00.000Z") }),
        new Date("2026-10-25T10:14:00.000Z"),
      ),
    ).toBe(false);
    expect(
      fluxEnRetard(
        flux({ derniereTentative: new Date("2026-10-25T10:00:00.000Z") }),
        new Date("2026-10-25T10:16:00.000Z"),
      ),
    ).toBe(true);
  });
});

describe("calculerProchainEssai — bords", () => {
  it("retombe sur l'intervalle par défaut si l'intervalle est invalide", () => {
    const essai = calculerProchainEssai({
      maintenant: new Date("2026-10-25T10:00:00.000Z"),
      intervalleMinutes: 0,
      echecsConsecutifs: 0,
      aleatoire: () => 0.5,
    });
    expect(essai.toISOString()).toBe("2026-10-25T10:05:00.000Z");
  });

  it("plafonne le backoff à 60 minutes", () => {
    const essai = calculerProchainEssai({
      maintenant: new Date("2026-10-25T10:00:00.000Z"),
      intervalleMinutes: 30,
      echecsConsecutifs: 10,
      aleatoire: () => 0.5,
    });
    expect(essai.toISOString()).toBe("2026-10-25T11:00:00.000Z");
  });

  it("utilise Math.random par défaut", () => {
    const essai = calculerProchainEssai({
      maintenant: new Date("2026-10-25T10:00:00.000Z"),
      intervalleMinutes: 5,
      echecsConsecutifs: 0,
    });
    expect(essai.getTime()).toBeGreaterThan(
      new Date("2026-10-25T10:00:00.000Z").getTime(),
    );
  });
});
