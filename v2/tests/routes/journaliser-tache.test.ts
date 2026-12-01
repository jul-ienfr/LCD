/**
 * Point d'entrée de journalisation des tâches externes (spec 006, FR-001).
 *
 * `sauvegarde` et `restauration-controle` tournent hors HTTP (scripts sur le
 * VPS, workflow GitHub). Sans cette route elles resteraient invisibles au
 * contrôle d'absence (FR-002) : une sauvegarde qui cesse de tourner ne
 * produirait aucune alerte. Le contrat est fermé :
 *
 *  - `CRON_SECRET` absent → 503 (la route se coupe) ;
 *  - en-tête invalide → 401, comparaison en temps constant ;
 *  - tâche non externe → 400 (les crons HTTP se journalisent eux-mêmes) ;
 *  - corps invalide → 400, compteurs non numériques ignorés ;
 *  - tâche signalée en erreur → la ligne est écrite en `erreur` et la réponse
 *    est 202 : l'enregistrement a réussi, pas la tâche.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  ecritures: [] as {
    nom: string;
    declencheur: string;
    statut?: string;
    compteurs?: Record<string, number>;
    erreur?: string;
  }[],
  cronSecret: "" as string,
}));

vi.mock("@/lib/env", () => ({
  get env() {
    return { CRON_SECRET: etat.cronSecret };
  },
}));

vi.mock("@/lib/server/journal-execution", () => ({
  executerTache: async (
    nom: string,
    declencheur: string,
    fn: () => Promise<{
      valeur: unknown;
      statut?: string;
      compteurs?: Record<string, number>;
    }>,
  ) => {
    const entree: (typeof etat.ecritures)[number] = { nom, declencheur };
    etat.ecritures.push(entree);
    try {
      const resultat = await fn();
      entree.statut = resultat.statut;
      entree.compteurs = resultat.compteurs;
      return resultat.valeur;
    } catch (erreur) {
      entree.statut = "erreur";
      entree.erreur = erreur instanceof Error ? erreur.message : String(erreur);
      throw erreur;
    }
  },
}));

import { POST } from "@/routes/api/cron/journaliser-tache/+server";

const SECRET = "secret-de-test-cron-0123456789abcdef";

beforeEach(() => {
  etat.ecritures.length = 0;
  etat.cronSecret = SECRET;
});

afterEach(() => {
  etat.cronSecret = "";
});

function requete(
  corps: unknown,
  entete: string | null = `Bearer ${SECRET}`,
): Request {
  const headers = new Headers();
  if (entete !== null) headers.set("authorization", entete);
  return new Request("http://localhost/api/cron/journaliser-tache", {
    method: "POST",
    headers,
    body: typeof corps === "string" ? corps : JSON.stringify(corps),
  });
}

const appeler = (request: Request) =>
  POST({ request } as Parameters<typeof POST>[0]);

describe("journalisation des tâches externes (FR-001)", () => {
  it("coupe la route sans CRON_SECRET", async () => {
    etat.cronSecret = "";
    const reponse = await appeler(requete({ tache: "sauvegarde" }));
    expect(reponse.status).toBe(503);
    expect(etat.ecritures).toEqual([]);
  });

  it("refuse un secret invalide ou absent", async () => {
    for (const entete of [null, "Bearer faux", `Bearer ${SECRET}-faux`]) {
      const reponse = await appeler(requete({ tache: "sauvegarde" }, entete));
      expect(reponse.status, String(entete)).toBe(401);
    }
    expect(etat.ecritures).toEqual([]);
  });

  it("accepte un secret valide sans préfixe Bearer", async () => {
    const reponse = await appeler(
      requete({ tache: "sauvegarde", statut: "ok" }, SECRET),
    );
    expect(reponse.status).toBe(201);
  });

  it("refuse une tâche qui a sa propre route HTTP", async () => {
    const reponse = await appeler(requete({ tache: "sync-ota" }));
    expect(reponse.status).toBe(400);
    expect(await reponse.json()).toMatchObject({ ok: false });
    expect(etat.ecritures).toEqual([]);
  });

  it("refuse un corps JSON invalide", async () => {
    const reponse = await appeler(requete("{pas du json"));
    expect(reponse.status).toBe(400);
    expect(etat.ecritures).toEqual([]);
  });

  it("journalise une sauvegarde réussie avec ses compteurs", async () => {
    const reponse = await appeler(
      requete({
        tache: "sauvegarde",
        statut: "ok",
        compteurs: { octets: 1024, tables: "18", ignoré: "n/a" },
      }),
    );
    expect(reponse.status).toBe(201);
    expect(etat.ecritures).toEqual([
      {
        nom: "sauvegarde",
        declencheur: "script",
        statut: "ok",
        compteurs: { octets: 1024, tables: 18 },
      },
    ]);
  });

  it("journalise un contrôle de restauration en échec et répond 202", async () => {
    const reponse = await appeler(
      requete({
        tache: "restauration-controle",
        statut: "erreur",
        erreur: "dump corrompu",
      }),
    );
    expect(reponse.status).toBe(202);
    expect(await reponse.json()).toMatchObject({
      ok: true,
      tache: "restauration-controle",
      statut: "erreur",
    });
    expect(etat.ecritures[0]).toMatchObject({
      nom: "restauration-controle",
      statut: "erreur",
      erreur: "dump corrompu",
    });
  });

  it("journalise une exécution ignorée sans la compter comme un échec", async () => {
    const reponse = await appeler(
      requete({ tache: "sauvegarde", statut: "ignore" }),
    );
    expect(reponse.status).toBe(201);
    expect(etat.ecritures[0]?.statut).toBe("ignore");
  });

  it("borne le message d'erreur transmis au journal", async () => {
    await appeler(
      requete({
        tache: "sauvegarde",
        statut: "erreur",
        erreur: "x".repeat(5000),
      }),
    );
    expect(etat.ecritures[0]?.erreur?.length).toBe(2000);
  });
});
