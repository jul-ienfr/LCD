/**
 * Cache d'états HA (spec 008, T027).
 *
 * Ce que ces tests protègent :
 *  - un état est réutilisé avant 30 s, jamais au-delà ;
 *  - le cache est bien PAR logement (deux logements ne se contaminent pas) ;
 *  - une valeur rendue ne peut pas modifier le cache par référence ;
 *  - la fenêtre du séjour n'est pas dans ce cache : elle reste recalculée.
 */

import { describe, expect, it } from "vitest";

import { CacheEtatsHa, TTL_ETATS_S } from "@/domain/ha/cache-etats";
import { actionAutorisee } from "@/domain/ha/fenetre";

const TENANT = "tenant-1";
const LOGEMENT = "log-1";

describe("CacheEtatsHa", () => {
  it("sert une valeur fraîche puis l'oublie après 30 s", () => {
    const cache = new CacheEtatsHa();
    cache.ecrire(TENANT, LOGEMENT, { clim_salon: 22 }, 1_000);

    expect(cache.lire(TENANT, LOGEMENT, 1_000 + 29_999)).toEqual({
      clim_salon: 22,
    });
    // 30 s pile : périmé, on ne sert pas une valeur d'âge douteux.
    expect(cache.lire(TENANT, LOGEMENT, 1_000 + TTL_ETATS_S * 1000)).toBeNull();
  });

  it("sépare les logements et les tenants", () => {
    const cache = new CacheEtatsHa();
    cache.ecrire(TENANT, "log-1", { hall: "on" }, 0);
    cache.ecrire(TENANT, "log-2", { hall: "off" }, 0);
    cache.ecrire("tenant-2", "log-1", { hall: "inconnu" }, 0);

    expect(cache.lire(TENANT, "log-1", 0)).toEqual({ hall: "on" });
    expect(cache.lire(TENANT, "log-2", 0)).toEqual({ hall: "off" });
    expect(cache.lire("tenant-2", "log-1", 0)).toEqual({ hall: "inconnu" });
  });

  it("rend une copie : modifier le résultat ne change pas le cache", () => {
    const cache = new CacheEtatsHa();
    cache.ecrire(TENANT, LOGEMENT, { clim_salon: 22 }, 0);
    const lu = cache.lire(TENANT, LOGEMENT, 0)!;
    lu.clim_salon = 30;
    expect(cache.lire(TENANT, LOGEMENT, 0)).toEqual({ clim_salon: 22 });
  });

  it("vide un logement, un tenant, ou tout", () => {
    const cache = new CacheEtatsHa();
    cache.ecrire(TENANT, "log-1", { a: 1 }, 0);
    cache.ecrire(TENANT, "log-2", { b: 2 }, 0);
    cache.ecrire("tenant-2", "log-1", { c: 3 }, 0);

    cache.vider(TENANT, "log-1");
    expect(cache.lire(TENANT, "log-1", 0)).toBeNull();
    expect(cache.lire(TENANT, "log-2", 0)).not.toBeNull();

    cache.vider(TENANT);
    expect(cache.lire(TENANT, "log-2", 0)).toBeNull();
    expect(cache.lire("tenant-2", "log-1", 0)).not.toBeNull();

    cache.vider();
    expect(cache.lire("tenant-2", "log-1", 0)).toBeNull();
  });

  it("ne met JAMAIS la fenêtre du séjour en cache", () => {
    // Un état d'appareil peut être vieux de 29 s ; la fenêtre, non. À
    // 11 h 01 le jour du départ, l'action est refusée même si un état vient
    // d'être mis en cache à 11 h 00.
    const cache = new CacheEtatsHa();
    cache.ecrire(TENANT, LOGEMENT, { clim_salon: 22 }, 0);

    const decision = actionAutorisee({
      reservation: { debut: "2026-12-01", fin: "2026-12-05", statut: "confirmee" },
      logement: { checkinHeure: "15:00", checkoutHeure: "11:00" },
      maintenant: "2026-12-05T11:01:00.000Z",
    });
    expect(decision.autorisee).toBe(false);
    expect(decision.motif).toBe("hors_fenetre");
    expect(cache.lire(TENANT, LOGEMENT, 0)).not.toBeNull();
  });
});
