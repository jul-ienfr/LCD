/**
 * Agent local — service serveur : authentification, attente, application.
 *
 * Les dépôts sont remplacés : ce test prouve les décisions, pas PostgreSQL.
 * Ce qui doit rester vrai :
 *  - un jeton inconnu ou mal formé est refusé ;
 *  - une commande terminale est rendue sans être réouverte ;
 *  - un résultat de rotation valide écrit la clé dans le guide et l'audit ;
 *  - une clé conservée ou un repli n'écrit rien.
 */
import { describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  invites: [] as Array<{ tenantId: string; id: string; data: unknown }>,
  principaux: [] as Array<{ tenantId: string; id: string; data: unknown }>,
  audits: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/infrastructure/db/repositories/logement-repository", () => ({
  DrizzleLogementRepository: class {
    async mettreAJourWifiInvite(
      tenantId: string,
      id: string,
      data: unknown,
    ): Promise<void> {
      etat.invites.push({ tenantId, id, data });
    }
    async mettreAJourWifiPrincipal(
      tenantId: string,
      id: string,
      data: unknown,
    ): Promise<void> {
      etat.principaux.push({ tenantId, id, data });
    }
  },
}));

vi.mock("@/infrastructure/db/client", () => ({
  withTenant: async (
    _tenantId: string,
    fn: (tx: unknown) => Promise<unknown>,
  ) =>
    fn({
      insert: () => ({
        values: async (valeurs: Record<string, unknown>) => {
          etat.audits.push(valeurs);
        },
      }),
    }),
}));

import {
  appliquerCommandeLocale,
  attendreCommande,
  authentifierAgent,
} from "@/lib/server/agent-local";
import {
  genererJetonAgent,
  type CommandeLocale,
} from "@/domain/agent-local";
import type { CommandesLocalesRepository } from "@/application/ports/commandes-locales";

const SITE = {
  id: "site-1",
  tenantId: "tenant-1",
  code: "box-sud",
  nom: "Box Sud",
  boxId: "box-sud",
  baseUrl: "https://box.example",
  runtime: "ha" as const,
  actif: true,
  agentTokenHash: null as string | null,
  agentTokenPrefixe: null as string | null,
  agentTransport: "https" as const,
  agentDernierContactLe: null,
  agentVersion: null,
};

function commande(
  surcharge: Partial<CommandeLocale> = {},
): CommandeLocale {
  return {
    id: "cmd-1",
    tenantId: "tenant-1",
    siteId: "site-1",
    logementId: "log-1",
    type: "wifi_invite_creer",
    ref: "wifi:log-1:2026-12-02",
    payload: { acteur: "hote@lcd.test" },
    statut: "reussie",
    prisPar: "agent-1",
    verrouilleJusqua: null,
    resultat: {
      statut: "rotation",
      cle: "Abcdef234567",
      ssid: "LCD-Guest-log1",
      expireLe: "2026-12-02T10:00:00.000Z",
      externalId: "invite-1",
    },
    erreur: null,
    tentatives: 1,
    expireLe: "2026-12-01T10:00:00.000Z",
    appliqueLe: null,
    creeLe: "2026-12-01T09:00:00.000Z",
    majLe: "2026-12-01T09:00:00.000Z",
    termineLe: "2026-12-01T09:00:10.000Z",
    ...surcharge,
  };
}

function depot(faux: Partial<CommandesLocalesRepository>): CommandesLocalesRepository {
  return faux as CommandesLocalesRepository;
}

function requete(jeton: string): Request {
  return new Request("http://localhost/api/agent/commandes", {
    method: "POST",
    headers: { authorization: `Bearer ${jeton}` },
  });
}

describe("authentification de l'agent", () => {
  it("accepte le jeton appairé et trace le contact", async () => {
    const jeton = genererJetonAgent();
    const contact: string[] = [];
    const resultat = await authentifierAgent(requete(jeton.jeton), {
      repo: depot({
        trouverSiteParJetonHash: async (hash) =>
          hash === jeton.hash ? { ...SITE, agentTokenHash: jeton.hash } : null,
        marquerContactSite: async () => {
          contact.push("ok");
        },
      }),
      limiteur: { autoriser: () => true },
    });
    expect(resultat.ok).toBe(true);
    expect(contact).toHaveLength(1);
  });

  it("refuse un jeton inconnu ou mal formé", async () => {
    const jeton = genererJetonAgent();
    const inconnu = await authentifierAgent(requete(jeton.jeton), {
      repo: depot({ trouverSiteParJetonHash: async () => null }),
      limiteur: { autoriser: () => true },
    });
    expect(inconnu.ok).toBe(false);
    if (!inconnu.ok) expect(inconnu.reponse.status).toBe(401);

    const malForme = await authentifierAgent(requete("Bearer x"), {
      repo: depot({ trouverSiteParJetonHash: async () => null }),
      limiteur: { autoriser: () => true },
    });
    expect(malForme.ok).toBe(false);
    if (!malForme.ok) expect(malForme.reponse.status).toBe(401);
  });

  it("refuse un site désactivé et un débit excessif", async () => {
    const jeton = genererJetonAgent();
    const site = { ...SITE, actif: false, agentTokenHash: jeton.hash };
    const desactive = await authentifierAgent(requete(jeton.jeton), {
      repo: depot({ trouverSiteParJetonHash: async () => site }),
      limiteur: { autoriser: () => true },
    });
    expect(desactive.ok).toBe(false);

    const limite = await authentifierAgent(requete(jeton.jeton), {
      repo: depot({ trouverSiteParJetonHash: async () => site }),
      limiteur: { autoriser: () => false },
    });
    expect(limite.ok).toBe(false);
    if (!limite.ok) expect(limite.reponse.status).toBe(429);
  });
});

describe("attente d'une commande", () => {
  it("rend la commande dès qu'elle est terminale", async () => {
    let appels = 0;
    const resultat = await attendreCommande("tenant-1", "site-1", "ref", {
      repo: depot({
        trouver: async () => {
          appels += 1;
          return commande({ statut: appels >= 2 ? "reussie" : "en_cours" });
        },
      }),
      attendre: async () => {},
      intervalleMs: 1,
      timeoutMs: 1_000,
    });
    expect(resultat?.statut).toBe("reussie");
    expect(appels).toBe(2);
  });

  it("rend la commande en attente à l'expiration de l'attente", async () => {
    const resultat = await attendreCommande("tenant-1", "site-1", "ref", {
      repo: depot({ trouver: async () => commande({ statut: "en_attente" }) }),
      attendre: async () => {},
      timeoutMs: 0,
    });
    expect(resultat?.statut).toBe("en_attente");
  });
});

describe("application d'un résultat", () => {
  it("écrit la clé de rotation et l'audit, sans clé en clair dans le journal", async () => {
    etat.invites = [];
    etat.audits = [];
    const marquees: string[] = [];
    const applique = await appliquerCommandeLocale(commande(), {
      repo: depot({
        marquerAppliquee: async (_tenant, id) => {
          marquees.push(id);
        },
      }),
    });
    expect(applique).toBe(true);
    expect(etat.invites[0]).toMatchObject({
      tenantId: "tenant-1",
      id: "log-1",
      data: {
        ssid: "LCD-Guest-log1",
        cle: "Abcdef234567",
        externalId: "invite-1",
      },
    });
    expect(etat.audits[0]).toMatchObject({
      action: "logement.wifi_rotation",
      qui: "hote@lcd.test",
    });
    expect(JSON.stringify(etat.audits[0])).not.toContain("Abcdef234567");
    expect(marquees).toEqual(["cmd-1"]);
  });

  it("n'écrit rien quand la clé est conservée ou le repli manuel", async () => {
    etat.invites = [];
    const marquees: string[] = [];
    const conservee = commande({
      resultat: {
        statut: "conservee",
        cle: "Abcdef234567",
        ssid: "LCD-Guest-log1",
        expireLe: null,
        externalId: "invite-1",
        motif: "encore_valable",
      },
    });
    await appliquerCommandeLocale(conservee, {
      repo: depot({
        marquerAppliquee: async (_t, id) => {
          marquees.push(id);
        },
      }),
    });
    expect(etat.invites).toHaveLength(0);
    expect(marquees).toEqual(["cmd-1"]);
  });

  it("applique un changement de réseau principal", async () => {
    etat.principaux = [];
    await appliquerCommandeLocale(
      commande({
        type: "wifi_principal_changer",
        resultat: { ssid: "Maison", cle: "NouvelleCle123" },
      }),
      {
        repo: depot({ marquerAppliquee: async () => {} }),
      },
    );
    expect(etat.principaux[0]).toMatchObject({
      id: "log-1",
      data: { ssid: "Maison", password: "NouvelleCle123" },
    });
  });

  it("refuse un résultat réussi mais hors normes au lieu d'écrire une clé fausse", async () => {
    etat.invites = [];
    await expect(
      appliquerCommandeLocale(
        commande({
          resultat: {
            statut: "rotation",
            cle: "court",
            ssid: "LCD-Guest-log1",
            expireLe: "2026-12-02T10:00:00.000Z",
            externalId: "invite-1",
          },
        }),
        { repo: depot({ marquerAppliquee: async () => {} }) },
      ),
    ).rejects.toThrow();
    expect(etat.invites).toHaveLength(0);
  });

  it("ne réapplique pas une commande déjà appliquée", async () => {
    etat.invites = [];
    const marquees: string[] = [];
    const applique = await appliquerCommandeLocale(
      commande({ appliqueLe: "2026-12-01T09:00:11.000Z" }),
      {
        repo: depot({
          marquerAppliquee: async (_t, id) => {
            marquees.push(id);
          },
        }),
      },
    );
    expect(applique).toBe(false);
    expect(etat.invites).toHaveLength(0);
    expect(marquees).toHaveLength(0);
  });

  it("marque appliquée une commande HA qui n'a pas de logement cible", async () => {
    const marquees: string[] = [];
    const applique = await appliquerCommandeLocale(
      commande({
        type: "ha_lire",
        logementId: null,
        resultat: { etats: { hall: "on" } },
      }),
      {
        repo: depot({
          marquerAppliquee: async (_t, id) => {
            marquees.push(id);
          },
        }),
      },
    );
    expect(applique).toBe(false);
    expect(marquees).toEqual(["cmd-1"]);
  });
});
