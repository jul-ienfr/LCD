import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  zones: [] as { id: string; nom: string; couleur: string | null; description: string | null }[],
  tenants: [] as string[],
}));

vi.mock("@/infrastructure/db/repositories/zone-repository", () => ({
  DrizzleZoneRepository: class {
    async lister(tenantId: string) {
      etat.tenants.push(tenantId);
      return etat.zones;
    }
  },
}));

import { resoudreFiltreZone } from "@/lib/server/filtre-zone";

const TENANT = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  etat.tenants.length = 0;
  etat.zones = [
    {
      id: "zone-centre",
      nom: "Centre",
      couleur: "#112233",
      description: null,
    },
    {
      id: "zone-nord",
      nom: "Nord",
      couleur: null,
      description: "Secteur nord",
    },
  ];
});

describe("résolution du filtre de zone (FR-051)", () => {
  it("ne filtre rien sans paramètre et expose le référentiel du tenant", async () => {
    const resultat = await resoudreFiltreZone(
      new URL("https://lcd.test/hote/rapports"),
      TENANT,
    );

    expect(resultat.zoneId).toBeUndefined();
    expect(resultat.zones).toEqual([
      { id: "zone-centre", nom: "Centre" },
      { id: "zone-nord", nom: "Nord" },
    ]);
    expect(etat.tenants).toEqual([TENANT]);
  });

  it("accepte une zone du tenant", async () => {
    const resultat = await resoudreFiltreZone(
      new URL("https://lcd.test/hote/compta?zone=zone-nord"),
      TENANT,
    );

    expect(resultat.zoneId).toBe("zone-nord");
  });

  it("refuse une zone étrangère au lieu d’élargir au tenant", async () => {
    await expect(
      resoudreFiltreZone(
        new URL("https://lcd.test/hote/rapports?zone=zone-autre-tenant"),
        TENANT,
      ),
    ).rejects.toMatchObject({ status: 400 });
  });

  it("ignore un paramètre vide", async () => {
    const resultat = await resoudreFiltreZone(
      new URL("https://lcd.test/hote/compta?zone=%20%20"),
      TENANT,
    );

    expect(resultat.zoneId).toBeUndefined();
  });
});
