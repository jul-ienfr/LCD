/**
 * Port HA orienté sites : direct quand aucun agent, file quand le site est
 * appairé. Les dépôts et la box directe sont remplacés ; ce test prouve le
 * routage et l'annulation d'une commande restée en attente.
 */
import { describe, expect, it, vi } from "vitest";
import type { PortHa } from "@/application/services/commander-ha";
import type { CommandesLocalesRepository } from "@/application/ports/commandes-locales";
import type { CommandeLocale } from "@/domain/agent-local";
import type { Site } from "@/domain/portes/porte";
import { creerPortHaSelonSites } from "@/lib/server/port-ha-sites";

function site(agent: boolean): Site {
  return {
    id: "site-1",
    tenantId: "tenant-1",
    code: "box-sud",
    nom: "Box Sud",
    boxId: "box-sud",
    baseUrl: "https://box.example",
    runtime: "ha",
    actif: true,
    agentTokenHash: agent ? "hash" : null,
    agentTransport: "https",
  };
}

function commande(surcharge: Partial<CommandeLocale> = {}): CommandeLocale {
  return {
    id: "cmd-1",
    tenantId: "tenant-1",
    siteId: "site-1",
    logementId: "log-1",
    type: "ha_lire",
    ref: "ref",
    payload: {},
    statut: "reussie",
    prisPar: "agent",
    verrouilleJusqua: null,
    resultat: { etats: { hall: "on" } },
    erreur: null,
    tentatives: 1,
    expireLe: new Date(Date.now() + 60_000).toISOString(),
    appliqueLe: null,
    creeLe: new Date().toISOString(),
    majLe: new Date().toISOString(),
    termineLe: new Date().toISOString(),
    ...surcharge,
  };
}

function depot(
  resultat: CommandeLocale | null,
  journal: string[],
  capture?: (data: { type: string; payload: Record<string, unknown> }) => void,
) {
  return {
    async creer(data: { type: string; payload: Record<string, unknown> }) {
      journal.push(`creer:${data.type}`);
      capture?.(data);
      return {
        commande: commande({
          type: data.type as CommandeLocale["type"],
          payload: data.payload,
          statut: "en_attente",
        }),
        creee: true,
      };
    },
    async trouver() {
      return resultat;
    },
    async expirer() {
      journal.push("expirer");
      return true;
    },
  } as unknown as CommandesLocalesRepository;
}

function directFaux(journal: string[]): PortHa {
  return {
    async lire(_boxId, entites) {
      journal.push(`direct:lire:${entites.join(",")}`);
      return { hall: "direct" };
    },
    async commander(input) {
      journal.push(`direct:commander:${input.cible}`);
    },
  };
}

describe("port HA selon les sites", () => {
  it("garde le chemin direct quand le site n'a pas d'agent", async () => {
    const journal: string[] = [];
    const port = creerPortHaSelonSites({
      tenantId: "tenant-1",
      logementId: "log-1",
      acteur: "test",
      sites: [site(false)],
      direct: directFaux(journal),
      repo: depot(null, journal),
    });
    expect(await port.lire("box-sud", ["hall"])).toEqual({ hall: "direct" });
    await port.commander({
      boxId: "box-sud",
      domaine: "script",
      service: "unlock_garde",
      cible: "hall",
      valeur: null,
    });
    expect(journal).toEqual([
      "direct:lire:hall",
      "direct:commander:hall",
    ]);
  });

  it("lit via l'agent quand le site est appairé, sans appeler la box", async () => {
    const journal: string[] = [];
    const port = creerPortHaSelonSites({
      tenantId: "tenant-1",
      logementId: "log-1",
      acteur: "test",
      sites: [site(true)],
      direct: directFaux(journal),
      repo: depot(commande(), journal),
      attendre: async () => {},
      intervalleMs: 1,
      timeoutMs: 500,
    });
    expect(await port.lire("box-sud", ["hall"])).toEqual({ hall: "on" });
    expect(journal).toEqual(["creer:ha_lire"]);
  });

  it("envoie une commande HA confirmée via l'agent", async () => {
    const journal: string[] = [];
    let recue: Record<string, unknown> | null = null;
    const port = creerPortHaSelonSites({
      tenantId: "tenant-1",
      logementId: "log-1",
      acteur: "hote@lcd.test",
      sites: [site(true)],
      direct: directFaux(journal),
      repo: depot(
        commande({ type: "ha_commander", resultat: { ok: true } }),
        journal,
        (data) => {
          recue = data.payload;
        },
      ),
      attendre: async () => {},
      intervalleMs: 1,
      timeoutMs: 500,
    });
    await port.commander({
      boxId: "box-sud",
      domaine: "script",
      service: "unlock_garde",
      cible: "hall",
      valeur: null,
      confirme: true,
    });
    expect(recue).toMatchObject({
      boxId: "box-sud",
      domaine: "script",
      service: "unlock_garde",
      cible: "hall",
      confirme: true,
      acteur: "hote@lcd.test",
    });
    expect(journal).toEqual(["creer:ha_commander"]);
  });

  it("annule et échoue quand l'agent ne répond pas", async () => {
    const journal: string[] = [];
    const port = creerPortHaSelonSites({
      tenantId: "tenant-1",
      logementId: "log-1",
      acteur: "test",
      sites: [site(true)],
      direct: directFaux(journal),
      repo: depot(commande({ statut: "en_attente" }), journal),
      attendre: async () => {},
      intervalleMs: 1,
      timeoutMs: 0,
    });
    await expect(port.lire("box-sud", ["hall"])).rejects.toThrow();
    expect(journal).toEqual(["creer:ha_lire", "expirer"]);
  });

  it("propage le refus de la box et n'appelle jamais le direct", async () => {
    const journal: string[] = [];
    const port = creerPortHaSelonSites({
      tenantId: "tenant-1",
      logementId: "log-1",
      acteur: "test",
      sites: [site(true)],
      direct: directFaux(journal),
      repo: depot(
        commande({
          type: "ha_commander",
          statut: "echec",
          resultat: null,
          erreur: "script refusé",
        }),
        journal,
      ),
      attendre: async () => {},
      intervalleMs: 1,
      timeoutMs: 500,
    });
    await expect(
      port.commander({
        boxId: "box-sud",
        domaine: "script",
        service: "unlock_garde",
        cible: "hall",
        valeur: null,
      }),
    ).rejects.toThrow("script refusé");
    expect(journal).toEqual(["creer:ha_commander", "expirer"]);
  });
});
