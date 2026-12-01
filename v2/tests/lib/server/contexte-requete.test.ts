/**
 * FR-021 (spec 006) — contexte de requête ambiant.
 *
 * L'identifiant de requête doit suivre toute la pile asynchrone d'une
 * requête (pages staff, actions, crons, API), pas seulement l'API v1 : ici on
 * vérifie qu'il traverse les `await`, que deux requêtes concurrentes ne se
 * mélangent pas, et qu'une ligne de journal le porte sans qu'on le répète.
 */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  configurerContexteJournal,
  configurerPersistanceJournal,
  logInfo,
} from "@/lib/logger";
import {
  brancherContexteJournal,
  contexteCourant,
  enrichirContexte,
  executerAvecContexte,
  requestIdCourant,
} from "@/lib/server/contexte-requete";

afterEach(() => {
  configurerContexteJournal(null);
  configurerPersistanceJournal(null);
  vi.restoreAllMocks();
});

const attendre = (ms: number) =>
  new Promise((resoudre) => setTimeout(resoudre, ms));

describe("executerAvecContexte (FR-021)", () => {
  it("hors requête, aucun contexte n'est exposé", () => {
    expect(contexteCourant()).toBeUndefined();
    expect(requestIdCourant()).toBeNull();
  });

  it("expose le contexte au fil des await", async () => {
    const vu = await executerAvecContexte(
      { requestId: "req-1", chemin: "/hote", methode: "GET" },
      async () => {
        await attendre(1);
        const pendant = contexteCourant();
        await attendre(1);
        return { pendant, apres: requestIdCourant() };
      },
    );

    expect(vu.pendant).toMatchObject({
      requestId: "req-1",
      chemin: "/hote",
      methode: "GET",
    });
    expect(vu.apres).toBe("req-1");
  });

  it("deux requêtes concurrentes ne se mélangent pas", async () => {
    const tracer = (requestId: string) =>
      executerAvecContexte({ requestId }, async () => {
        const vus: (string | null)[] = [];
        for (let i = 0; i < 5; i += 1) {
          await attendre(1);
          vus.push(requestIdCourant());
        }
        return vus;
      });

    const [a, b] = await Promise.all([tracer("req-a"), tracer("req-b")]);

    expect(a).toEqual(Array(5).fill("req-a"));
    expect(b).toEqual(Array(5).fill("req-b"));
  });

  it("le contexte redevient vide après l'exécution", async () => {
    await executerAvecContexte({ requestId: "req-x" }, async () => {
      await attendre(1);
    });

    expect(requestIdCourant()).toBeNull();
  });

  it("enrichirContexte complète sans écraser l'identifiant", () => {
    executerAvecContexte({ requestId: "req-2" }, () => {
      enrichirContexte({ tenantId: "t-1", acteur: "u-1" });
      enrichirContexte({ tenantId: undefined, acteur: "u-2" });

      expect(contexteCourant()).toMatchObject({
        requestId: "req-2",
        tenantId: "t-1",
        acteur: "u-2",
      });
    });
  });

  it("enrichirContexte hors requête ne fait rien", () => {
    expect(() => enrichirContexte({ tenantId: "t-1" })).not.toThrow();
    expect(contexteCourant()).toBeUndefined();
  });
});

describe("brancherContexteJournal (FR-021)", () => {
  it("chaque ligne de journal porte l'identifiant de la requête", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const lignes: Record<string, unknown>[] = [];
    configurerPersistanceJournal((_niveau, _message, contexte) => {
      lignes.push(contexte);
    });
    brancherContexteJournal();

    await executerAvecContexte(
      { requestId: "req-3", chemin: "/hote/utilisateurs", methode: "POST" },
      async () => {
        await attendre(1);
        logInfo("utilisateur.desactive", { cible: "u-9" });
      },
    );

    expect(lignes).toHaveLength(1);
    expect(lignes[0]).toMatchObject({
      requestId: "req-3",
      chemin: "/hote/utilisateurs",
      methode: "POST",
      cible: "u-9",
    });
  });

  it("le contexte explicite de l'appelant reste prioritaire", () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const lignes: Record<string, unknown>[] = [];
    configurerPersistanceJournal((_niveau, _message, contexte) => {
      lignes.push(contexte);
    });
    brancherContexteJournal();

    executerAvecContexte({ requestId: "req-4" }, () => {
      logInfo("tache.manuelle", { requestId: "req-explicite" });
    });

    expect(lignes[0]?.requestId).toBe("req-explicite");
  });
});

describe("câblage serveur (FR-021)", () => {
  const lire = (chemin: string): string =>
    readFileSync(new URL(`../../../${chemin}`, import.meta.url), "utf8");

  it("`handle` exécute chaque requête dans le contexte ambiant", () => {
    const hooks = lire("src/hooks.server.ts");
    expect(hooks).toContain("executerAvecContexte(");
    expect(hooks).toContain("brancherContexteJournal()");
    expect(hooks).toContain("enrichirContexte(");
  });

  it("le journal d'exécution conserve la requête du déclencheur", () => {
    const journal = lire("src/lib/server/journal-execution.ts");
    expect(journal).toContain("requestIdCourant()");
    expect(journal).toContain("requestId: executionsTaches.requestId");
  });

  it("les planificateurs in-process tracent leurs cycles", () => {
    for (const fichier of [
      "src/lib/server/ics-scheduler.ts",
      "src/lib/server/fournisseur-scheduler.ts",
      "src/lib/server/planificateur-exploitation.ts",
    ]) {
      expect(lire(fichier)).toContain("executerCyclePlanifie(");
    }
  });
});
