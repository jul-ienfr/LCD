/**
 * Lecture groupée des états HA (spec 008, T029 / FR-026).
 *
 * Le point qui compte : une box sert plusieurs logements, donc une lecture
 * par box — pas une par logement. À 150 logements et 15 boxes, un
 * rafraîchissement froid doit produire 15 appels, pas 150.
 */

import { describe, expect, it, vi } from "vitest";

import { CacheEtatsHa } from "@/domain/ha/cache-etats";
import { lireEtatsParBox } from "@/lib/server/etats-ha-groupes";

function boite(reponse: (boxId: string, cibles: readonly string[]) => Record<string, unknown>) {
  return {
    lire: vi.fn(async (boxId: string, cibles: readonly string[]) => reponse(boxId, cibles)),
    commander: vi.fn(async () => {}),
  };
}

describe("lireEtatsParBox", () => {
  it("interroge une seule fois une box qui sert deux logements", async () => {
    const box = boite(() => ({ clim_salon: 22, hall: "on" }));
    const cache = new CacheEtatsHa();

    const resultat = await lireEtatsParBox({
      tenantId: "t1",
      box,
      cache,
      maintenantMs: 1_000,
      groupes: [
        { logementId: "log-1", boxId: "box-a", cibles: ["clim_salon"] },
        { logementId: "log-2", boxId: "box-a", cibles: ["hall"] },
      ],
    });

    expect(box.lire).toHaveBeenCalledTimes(1);
    expect(box.lire).toHaveBeenCalledWith("box-a", ["clim_salon", "hall"]);
    expect(resultat.lecturesBox).toBe(1);
    expect(resultat.etats.get("log-1")).toEqual({ clim_salon: 22 });
    expect(resultat.etats.get("log-2")).toEqual({ hall: "on" });
  });

  it("tient 150 logements en 15 appels, puis zéro en cache chaud", async () => {
    const box = boite((_, cibles) =>
      Object.fromEntries(cibles.map((cible) => [cible, 21])),
    );
    const cache = new CacheEtatsHa();
    const groupes = Array.from({ length: 150 }, (_, i) => ({
      logementId: `log-${i}`,
      boxId: `box-${Math.floor(i / 10)}`,
      cibles: ["clim_salon", "hall"],
    }));

    const froid = await lireEtatsParBox({
      tenantId: "t1",
      box,
      cache,
      maintenantMs: 0,
      groupes,
    });
    expect(froid.lecturesBox).toBe(15);
    expect(froid.etats.size).toBe(150);

    const chaud = await lireEtatsParBox({
      tenantId: "t1",
      box,
      cache,
      maintenantMs: 1_000,
      groupes,
    });
    expect(chaud.lecturesBox).toBe(0);
    expect(chaud.lecturesCache).toBe(150);
    expect(box.lire).toHaveBeenCalledTimes(15);
  });

  it("ne redemande que les cibles du logement périmé", async () => {
    const box = boite(() => ({ hall: "off" }));
    const cache = new CacheEtatsHa();
    // log-1 est frais, log-2 ne l'est pas.
    cache.ecrire("t1", "log-1", { hall: "on" }, 0);

    await lireEtatsParBox({
      tenantId: "t1",
      box,
      cache,
      maintenantMs: 1_000,
      groupes: [
        { logementId: "log-1", boxId: "box-a", cibles: ["hall"] },
        { logementId: "log-2", boxId: "box-a", cibles: ["hall"] },
      ],
    });

    expect(box.lire).toHaveBeenCalledTimes(1);
    expect(box.lire).toHaveBeenCalledWith("box-a", ["hall"]);
  });

  it("n'invente aucun état quand la box est muette", async () => {
    const box = {
      lire: vi.fn(async () => {
        throw new Error("timeout");
      }),
      commander: vi.fn(async () => {}),
    };
    const cache = new CacheEtatsHa();

    const resultat = await lireEtatsParBox({
      tenantId: "t1",
      box,
      cache,
      maintenantMs: 0,
      groupes: [{ logementId: "log-1", boxId: "box-a", cibles: ["hall"] }],
    });

    expect(resultat.etats.size).toBe(0);
    expect(cache.lire("t1", "log-1", 0)).toBeNull();
  });

  it("ne cache que les cibles réellement présentes dans la réponse", async () => {
    const box = boite(() => ({ hall: "on" }));
    const cache = new CacheEtatsHa();

    await lireEtatsParBox({
      tenantId: "t1",
      box,
      cache,
      maintenantMs: 0,
      groupes: [
        { logementId: "log-1", boxId: "box-a", cibles: ["hall", "clim_salon"] },
      ],
    });

    expect(cache.lire("t1", "log-1", 0)).toEqual({ hall: "on" });
  });

  it("ignore un logement sans cible sans appeler la box", async () => {
    const box = boite(() => ({}));
    const resultat = await lireEtatsParBox({
      tenantId: "t1",
      box,
      cache: new CacheEtatsHa(),
      groupes: [{ logementId: "log-1", boxId: "box-a", cibles: [] }],
    });
    expect(box.lire).not.toHaveBeenCalled();
    expect(resultat.etats.size).toBe(0);
  });
});
