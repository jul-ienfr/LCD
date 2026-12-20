/**
 * Import de configuration (spec 006, FR-059).
 *
 * La route d'aperçu ne doit jamais écrire : elle valide le fichier, calcule
 * le diff et répond. Le contrat est fermé :
 *  - session absente ou rôle insuffisant → 401/403 (mêmes règles que les
 *    autres exports) ;
 *  - corps trop gros → 413, avant même de lire le JSON ;
 *  - JSON invalide → 400 « JSON valide » ;
 *  - format étranger → 400, avec la liste des erreurs ;
 *  - fichier valide → 200 et un diff, sans écriture.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  session: null as null | {
    user: { email: string; role: string; actif: boolean; twoFactorEnabled: boolean };
  },
  diff: {
    logements: [],
    zonesACreer: [],
    zonesExistantes: [],
    fiscalChange: false,
    modulesChanges: [],
    resume: {
      crees: 0,
      modifies: 0,
      inchanges: 0,
      zonesACreer: 0,
      fiscal: false,
      modules: 0,
    },
  },
  appliqueAppele: false,
}));

vi.mock("@/lib/server/session", () => ({
  verifierAccesApi: (session: unknown, roles: readonly string[]) => {
    if (!session) return new Response("Non autorisé", { status: 401 });
    const role = (session as { user: { role: string } }).user.role;
    if (!roles.includes(role)) return new Response("Accès refusé", { status: 403 });
    return null;
  },
  tenantIdDeSession: () => "tenant-1",
}));

vi.mock("@/lib/server/configuration-portable", () => ({
  previsualiserImport: async () => etat.diff,
  appliquerImport: async () => {
    etat.appliqueAppele = true;
    return { diff: etat.diff, applique: true };
  },
  exporterConfiguration: async () => ({
    format: "lcd-configuration",
    version: 1,
    exporteLe: "2026-12-01T10:00:00.000Z",
    source: { slug: "lcd", nom: "LCD" },
    fiscal: null,
    zones: [],
    logements: [],
    reglages: {},
    modules: {},
  }),
}));

const { POST, _TAILLE_MAX_OCTETS: TAILLE_MAX_OCTETS } = await import(
  "../../src/routes/api/exports/configuration/previsualiser/+server"
);

function evenement(corps: string, tailleAnnoncee?: number) {
  return {
    url: new URL("http://localhost/api/exports/configuration/previsualiser"),
    cookies: { get: () => undefined },
    request: new Request("http://localhost/api/exports/configuration/previsualiser", {
      method: "POST",
      body: corps,
      headers:
        tailleAnnoncee === undefined
          ? undefined
          : { "content-length": String(tailleAnnoncee) },
    }),
    locals: { session: etat.session },
  } as never;
}

const fichierValide = JSON.stringify({
  format: "lcd-configuration",
  version: 1,
  logements: [
    {
      code: "LOG-001",
      nom: "Studio",
      bufferJours: 1,
      cutoffJours: 2,
      strategiePrix: "equilibre",
      guideLangueDefaut: "fr",
      zone: null,
    },
  ],
});

describe("aperçu d'import de configuration (FR-059)", () => {
  afterEach(() => {
    etat.session = null;
    etat.appliqueAppele = false;
  });

  it("refuse une requête sans session", async () => {
    const reponse = await POST(evenement(fichierValide) as never);
    expect(reponse.status).toBe(401);
  });

  it("refuse un rôle sans droit d'administration", async () => {
    etat.session = {
      user: { email: "x@y", role: "presta", actif: true, twoFactorEnabled: true },
    };
    const reponse = await POST(evenement(fichierValide) as never);
    expect(reponse.status).toBe(403);
  });

  it("refuse un corps trop gros avant de lire le JSON", async () => {
    etat.session = {
      user: { email: "a@b", role: "admin", actif: true, twoFactorEnabled: true },
    };
    const reponse = await POST(
      evenement(fichierValide, TAILLE_MAX_OCTETS + 1) as never,
    );
    expect(reponse.status).toBe(413);
  });

  it("refuse un JSON invalide", async () => {
    etat.session = {
      user: { email: "a@b", role: "admin", actif: true, twoFactorEnabled: true },
    };
    const reponse = await POST(evenement("{ pas du json") as never);
    expect(reponse.status).toBe(400);
    expect(await reponse.json()).toMatchObject({ ok: false });
  });

  it("refuse un format étranger avec la raison", async () => {
    etat.session = {
      user: { email: "a@b", role: "admin", actif: true, twoFactorEnabled: true },
    };
    const reponse = await POST(
      evenement(JSON.stringify({ format: "autre", version: 1 })) as never,
    );
    expect(reponse.status).toBe(400);
    const corps = await reponse.json();
    expect(corps.erreurs.join(" ")).toMatch(/configuration LCD/);
  });

  it("accepte un fichier valide et renvoie le diff sans écrire", async () => {
    etat.session = {
      user: { email: "a@b", role: "admin", actif: true, twoFactorEnabled: true },
    };
    etat.diff = {
      ...etat.diff,
      resume: { ...etat.diff.resume, crees: 1, zonesACreer: 1 },
    };
    const reponse = await POST(evenement(fichierValide) as never);
    expect(reponse.status).toBe(200);
    const corps = await reponse.json();
    expect(corps.ok).toBe(true);
    expect(corps.diff.resume.crees).toBe(1);
    expect(corps.fichier).toMatchObject({ logements: 1 });
    // L'aperçu ne doit jamais écrire.
    expect(etat.appliqueAppele).toBe(false);
  });
});
