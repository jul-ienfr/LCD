/**
 * Garde de capacité « réseau principal » : un adapter qui ne l'implémente pas
 * reste utilisable pour l'invité, l'appelant teste la capacité avant d'agir.
 */
import { describe, expect, it } from "vitest";
import type {
  WifiInvitePort,
  WifiPrincipalPort,
} from "@/application/ports/wifi-invite";
import { aWifiPrincipal } from "@/application/ports/wifi-invite";

const base: WifiInvitePort = {
  nom: "Test",
  estDisponible: async () => true,
  creerCle: async () => ({
    externalId: "1",
    cle: "cle12345",
    ssid: "S",
    expireLe: null,
  }),
  revoquerCle: async () => undefined,
};

/** Port de base, éventuellement enrichi de la capacité principale. */
function port(extra: Partial<WifiPrincipalPort> = {}): WifiInvitePort {
  return { ...base, ...extra };
}

describe("aWifiPrincipal", () => {
  it("reconnaît un adapter complet", () => {
    expect(
      aWifiPrincipal(
        port({
          lireReseauPrincipal: async () => null,
          changerReseauPrincipal: async () => ({ ssid: "S", cle: "c" }),
        }),
      ),
    ).toBe(true);
  });

  it("refuse un adapter sans lecture", () => {
    expect(
      aWifiPrincipal(
        port({
          changerReseauPrincipal: async () => ({ ssid: "S", cle: "c" }),
        }),
      ),
    ).toBe(false);
  });

  it("refuse un adapter sans changement", () => {
    expect(
      aWifiPrincipal(port({ lireReseauPrincipal: async () => null })),
    ).toBe(false);
  });

  it("refuse un adapter nu", () => {
    expect(aWifiPrincipal(port())).toBe(false);
  });
});
