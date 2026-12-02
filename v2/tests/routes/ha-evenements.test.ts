/**
 * Webhook entrant Home Assistant (spec 007, FR-014, T030).
 *
 * Contrat vérifié ici :
 *  - secret absent → 503, la route se coupe ;
 *  - signature absente ou fausse → 401, AUCUNE écriture ;
 *  - horodatage hors fenêtre → 401 (anti-rejeu) ;
 *  - site inconnu → 404, aucune écriture ;
 *  - signature valide → 202 et une ligne d'audit `qui: "ha"`.
 *
 * La vérification de signature précède toute lecture en base : c'est une
 * exigence de sécurité, pas un détail d'implémentation.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createHmac } from "node:crypto";

const SECRET = "secret-de-test-007";

const etat = vi.hoisted(() => ({
  ecritures: [] as Record<string, unknown>[],
  siteTrouve: true,
  porteTrouvee: true,
}));

vi.mock("@/infrastructure/db/client", () => ({
  sql: async () => {
    // `tenant_du_site` renvoie l'identifiant et le tenant du site.
    if (!etat.siteTrouve) return [];
    return [{ site_id: "site-1", tenant_id: "tenant-1" }];
  },
  withTenant: async (
    _tenantId: string,
    fn: (tx: unknown) => Promise<unknown>,
  ) =>
    fn({
      insert: () => ({
        values: async (valeur: Record<string, unknown>) => {
          etat.ecritures.push(valeur);
        },
      }),
    }),
}));

vi.mock("@/infrastructure/db/repositories/portes-repository", () => ({
  DrizzlePortesRepository: class {
    async listerPortes() {
      if (!etat.porteTrouvee) return [];
      return [
        { id: "porte-1", siteId: "site-1", code: "hall", actif: true },
      ];
    }
  },
}));

vi.mock("@/lib/logger", () => ({ logErreur: () => {} }));

import { POST } from "@/routes/api/ha/evenements/+server";

function signer(corps: string, secret = SECRET): string {
  return `sha256=${createHmac("sha256", secret).update(corps).digest("hex")}`;
}

function requete(
  corps: string,
  options: { signature?: string; horodatage?: number } = {},
): Request {
  const entetes = new Headers({ "content-type": "application/json" });
  if (options.signature !== undefined) {
    entetes.set("x-lcd-signature", options.signature);
  }
  const horodatage =
    options.horodatage ?? Math.floor(Date.now() / 1000);
  entetes.set("x-lcd-timestamp", String(horodatage));
  return new Request("https://lcd.test/api/ha/evenements", {
    method: "POST",
    headers: entetes,
    body: corps,
  });
}

const CORPS = JSON.stringify({
  type: "porte.ouverture",
  site: "site_santa_severa",
  porte: "hall",
  logement: "log1",
  outcome: "performed",
  reason: "",
});

beforeEach(() => {
  etat.ecritures.length = 0;
  etat.siteTrouve = true;
  etat.porteTrouvee = true;
  process.env.HA_WEBHOOK_SECRET = SECRET;
});

afterEach(() => {
  delete process.env.HA_WEBHOOK_SECRET;
});

describe("POST /api/ha/evenements", () => {
  it("se coupe en 503 quand le secret n'est pas configuré", async () => {
    delete process.env.HA_WEBHOOK_SECRET;
    const reponse = await POST({
      request: requete(CORPS, { signature: signer(CORPS) }),
    } as never);
    expect(reponse.status).toBe(503);
    expect(etat.ecritures).toHaveLength(0);
  });

  it("refuse une signature absente sans rien écrire", async () => {
    const reponse = await POST({ request: requete(CORPS) } as never);
    expect(reponse.status).toBe(401);
    expect(etat.ecritures).toHaveLength(0);
  });

  it("refuse une signature fausse sans rien écrire", async () => {
    const reponse = await POST({
      request: requete(CORPS, { signature: signer(CORPS, "mauvais-secret") }),
    } as never);
    expect(reponse.status).toBe(401);
    expect(etat.ecritures).toHaveLength(0);
  });

  it("refuse un corps modifié après signature (intégrité)", async () => {
    const signature = signer(CORPS);
    const corpsAltere = CORPS.replace('"log1"', '"log2"');
    const reponse = await POST({
      request: requete(corpsAltere, { signature }),
    } as never);
    expect(reponse.status).toBe(401);
    expect(etat.ecritures).toHaveLength(0);
  });

  it("refuse un horodatage trop ancien (anti-rejeu)", async () => {
    const ancien = Math.floor(Date.now() / 1000) - 3600;
    const reponse = await POST({
      request: requete(CORPS, { signature: signer(CORPS), horodatage: ancien }),
    } as never);
    expect(reponse.status).toBe(401);
    expect(etat.ecritures).toHaveLength(0);
  });

  it("refuse un site inconnu en 404 sans écrire", async () => {
    etat.siteTrouve = false;
    const reponse = await POST({
      request: requete(CORPS, { signature: signer(CORPS) }),
    } as never);
    expect(reponse.status).toBe(404);
    expect(etat.ecritures).toHaveLength(0);
  });

  it("refuse une porte inconnue du site en 404 sans écrire", async () => {
    etat.porteTrouvee = false;
    const reponse = await POST({
      request: requete(CORPS, { signature: signer(CORPS) }),
    } as never);
    expect(reponse.status).toBe(404);
    expect(etat.ecritures).toHaveLength(0);
  });

  it("accepte une signature valide et écrit une ligne d'audit `qui: ha`", async () => {
    const reponse = await POST({
      request: requete(CORPS, { signature: signer(CORPS) }),
    } as never);
    expect(reponse.status).toBe(202);
    expect(etat.ecritures).toHaveLength(1);
    expect(etat.ecritures[0]).toMatchObject({
      tenantId: "tenant-1",
      qui: "ha",
      action: "porte.ouverture",
      cible: "hall",
      ref: "log1",
    });
    // Aucun secret ni URL complète dans le payload d'audit.
    expect(JSON.stringify(etat.ecritures[0])).not.toContain(SECRET);
  });
});
