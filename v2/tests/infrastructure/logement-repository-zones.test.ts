import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  tenants: [] as string[],
  zoneTrouvee: false,
  logementTrouve: true,
  misesAJour: [] as { zoneId: string | null }[],
}));

vi.mock("@/infrastructure/db/client", () => ({
  withTenant: async (
    tenantId: string,
    fn: (tx: unknown) => Promise<unknown>,
  ) => {
    etat.tenants.push(tenantId);
    return fn({
      select: () => ({
        from: () => ({
          where: () => ({
            limit: async () =>
              etat.zoneTrouvee ? [{ id: "zone-1" }] : [],
          }),
        }),
      }),
      update: () => ({
        set: (valeur: { zoneId: string | null }) => {
          etat.misesAJour.push({ zoneId: valeur.zoneId });
          return {
            where: () => ({
              returning: async () =>
                etat.logementTrouve ? [{ id: "logement-1" }] : [],
            }),
          };
        },
      }),
    });
  },
}));

import { DrizzleLogementRepository } from "@/infrastructure/db/repositories/logement-repository";

const TENANT = "11111111-1111-4111-8111-111111111111";

beforeEach(() => {
  etat.tenants.length = 0;
  etat.zoneTrouvee = false;
  etat.logementTrouve = true;
  etat.misesAJour.length = 0;
});

describe("DrizzleLogementRepository.assignerZone (FR-051)", () => {
  it("affecte une zone après validation dans la transaction du tenant", async () => {
    etat.zoneTrouvee = true;
    const repository = new DrizzleLogementRepository();

    await repository.assignerZone(TENANT, "logement-1", "zone-1");

    expect(etat.tenants).toEqual([TENANT]);
    expect(etat.misesAJour).toEqual([{ zoneId: "zone-1" }]);
  });

  it("refuse une zone absente ou étrangère sans modifier le logement", async () => {
    const repository = new DrizzleLogementRepository();

    await expect(
      repository.assignerZone(TENANT, "logement-1", "zone-etrangere"),
    ).rejects.toMatchObject({ code: "ZONE_INVALIDE" });
    expect(etat.misesAJour).toEqual([]);
  });

  it("détache la zone sans exiger de référence de zone", async () => {
    const repository = new DrizzleLogementRepository();

    await repository.assignerZone(TENANT, "logement-1", null);

    expect(etat.misesAJour).toEqual([{ zoneId: null }]);
  });

  it("signale un logement absent ou étranger au tenant", async () => {
    etat.logementTrouve = false;
    const repository = new DrizzleLogementRepository();

    await expect(
      repository.assignerZone(TENANT, "logement-etranger", null),
    ).rejects.toMatchObject({ code: "LOGEMENT_INTROUVABLE" });
  });
});
