/**
 * Webhook `etat.*` — la box pousse un état (spec 008, T026).
 *
 * Ce que ces tests protègent, et qui n'est pas visible ailleurs :
 *
 * - un `entity_id` glissé dans `cible` est refusé : il ne doit jamais entrer
 *   dans le modèle (SC-004), même depuis une box compromise ;
 * - un logement inconnu de ce site ne crée pas d'état orphelin ;
 * - une poussée plus ancienne que ce qu'on a déjà n'écrase rien ;
 * - les événements de porte continuent de passer par le même webhook, sans
 *   que l'ajout des états ne les casse.
 */

import { beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";

const SECRET = "secret-de-test-008";

const etat = vi.hoisted(() => ({
  upserts: [] as Record<string, unknown>[],
  audit: [] as Record<string, unknown>[],
  siteTrouve: true,
  logementTrouve: true,
  reponseUpsert: true,
}));

vi.mock("@/infrastructure/db/client", () => ({
  // Le vrai `sql` est un tag de gabarit : on inspecte le texte pour savoir
  // quelle requête on simule. Plus lisible qu'une file d'appels, et ça évite
  // qu'un test dépende de l'ordre des requêtes.
  sql: vi.fn(async (gabarit: unknown) => {
    const texte = Array.isArray(gabarit)
      ? (gabarit as string[]).join("?")
      : String(gabarit);
    if (texte.includes("tenant_du_site")) {
      return etat.siteTrouve
        ? [{ site_id: "site-1", tenant_id: "tenant-1" }]
        : [];
    }
    if (texte.includes("FROM logements")) {
      return etat.logementTrouve ? [{ id: "logement-1" }] : [];
    }
    return [];
  }),
  withTenant: async (
    _tenantId: string,
    fn: (tx: unknown) => Promise<unknown>,
  ) =>
    fn({
      insert: () => ({
        values: async (valeur: Record<string, unknown>) => {
          etat.audit.push(valeur);
        },
      }),
    }),
}));

vi.mock("@/infrastructure/db/repositories/etats-ha-repository", () => ({
  DrizzleEtatsHaRepository: class {
    async upsert(input: Record<string, unknown>) {
      etat.upserts.push(input);
      return { ecrit: etat.reponseUpsert };
    }
  },
}));

vi.mock("@/infrastructure/db/repositories/portes-repository", () => ({
  DrizzlePortesRepository: class {
    async listerPortes() {
      return [{ id: "porte-1", siteId: "site-1", code: "hall", actif: true }];
    }
  },
}));

vi.mock("@/lib/logger", () => ({ logErreur: () => {} }));

import { POST } from "@/routes/api/ha/evenements/+server";

function signer(corps: string): string {
  return `sha256=${createHmac("sha256", SECRET).update(corps).digest("hex")}`;
}

function requete(corps: string): Request {
  const entetes = new Headers({ "content-type": "application/json" });
  entetes.set("x-lcd-signature", signer(corps));
  entetes.set("x-lcd-timestamp", String(Math.floor(Date.now() / 1000)));
  return new Request("https://lcd.test/api/ha/evenements", {
    method: "POST",
    headers: entetes,
    body: corps,
  });
}

function corpsEtat(extra: Record<string, unknown> = {}): string {
  return JSON.stringify({
    type: "etat.consigne_clim",
    site: "site_santa_severa",
    logement: "log1",
    cible: "clim_salon",
    capacite: "consigne_clim",
    valeur: 21.5,
    constate: "2026-12-03T21:14:00Z",
    ...extra,
  });
}

beforeEach(() => {
  etat.upserts.length = 0;
  etat.audit.length = 0;
  etat.siteTrouve = true;
  etat.logementTrouve = true;
  etat.reponseUpsert = true;
  process.env.HA_WEBHOOK_SECRET = SECRET;
});

describe("POST /api/ha/evenements — états", () => {
  it("accepte un état valide et l'écrit", async () => {
    const reponse = await POST({ request: requete(corpsEtat()) } as never);
    expect(reponse.status).toBe(202);
    expect(etat.upserts).toHaveLength(1);
    expect(etat.upserts[0]).toMatchObject({
      logementId: "logement-1",
      cible: "clim_salon",
      capacite: "consigne_clim",
      valeur: 21.5,
    });
  });

  it("refuse un entity_id comme cible", async () => {
    const reponse = await POST({
      request: requete(corpsEtat({ cible: "climate.salon" })),
    } as never);
    expect(reponse.status).toBe(400);
    expect(etat.upserts).toHaveLength(0);
  });

  it("refuse une cible avec espace ou majuscule", async () => {
    for (const cible of ["Clim Salon", "clim-salon", "clim salon", ""]) {
      const reponse = await POST({
        request: requete(corpsEtat({ cible })),
      } as never);
      expect(reponse.status).toBe(400);
    }
    expect(etat.upserts).toHaveLength(0);
  });

  it("refuse un logement inconnu de ce site, sans rien écrire", async () => {
    etat.logementTrouve = false;

    const reponse = await POST({ request: requete(corpsEtat()) } as never);
    expect(reponse.status).toBe(404);
    expect(etat.upserts).toHaveLength(0);
  });

  it("répond 202 même quand la poussée est plus ancienne (rien à faire)", async () => {
    etat.reponseUpsert = false;
    const reponse = await POST({ request: requete(corpsEtat()) } as never);
    // La box ne doit pas insister : réessayer ne changerait rien.
    expect(reponse.status).toBe(202);
  });

  it("utilise l'heure de réception quand `constate` est illisible", async () => {
    await POST({
      request: requete(corpsEtat({ constate: "pas une date" })),
    } as never);
    const constateLe = etat.upserts[0]?.constateLe as string;
    expect(Number.isNaN(Date.parse(constateLe))).toBe(false);
    // À défaut d'une date valide, on prend maintenant : l'état n'est pas
    // éternellement « frais » pour autant.
    expect(Math.abs(Date.parse(constateLe) - Date.now())).toBeLessThan(60_000);
  });

  it("ne casse pas les événements de porte", async () => {
    const corpsPorte = JSON.stringify({
      type: "porte.ouverture",
      site: "site_santa_severa",
      porte: "hall",
      logement: "log1",
      outcome: "performed",
      reason: "",
    });
    const reponse = await POST({ request: requete(corpsPorte) } as never);
    expect(reponse.status).toBe(202);
    expect(etat.audit).toHaveLength(1);
    expect(etat.audit[0]).toMatchObject({ action: "porte.ouverture" });
  });
});
