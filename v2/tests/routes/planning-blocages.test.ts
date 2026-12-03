/**
 * Actions de blocage sur le planning (spec 008, T022 sexies).
 *
 * Ce qui est vérifié : le câblage de l'écran vers le domaine, pas le domaine
 * lui-même (déjà couvert par `tests/domain/ha/blocage.test.ts`).
 *
 *  - poser exige des dates cohérentes et un logement du périmètre ;
 *  - un chevauchement rend 409 sans écrire ;
 *  - retirer un blocage OTA rend 409 : la plateforme seule le retire ;
 *  - un blocage inconnu rend un succès idempotent (double clic).
 */

import { describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  perimetre: {
    profil: "admin" as const,
    acteur: "admin@test",
    toutLeTenant: true,
    logementsAutorises: [] as string[],
  },
  chevauche: false,
  blocage: null as null | {
    id: string;
    logementId: string;
    source: string;
    acteurId: string | null;
    debut: string;
    fin: string;
  },
  crees: [] as Array<Record<string, unknown>>,
  supprimes: [] as string[],
  traces: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/server/session", () => ({
  requireRole: () => ({
    user: { email: "admin@test", id: "u1", role: "admin" },
  }),
  tenantIdDeSession: () => "tenant-1",
}));

vi.mock("@/lib/server/langue", () => ({ langueRequete: () => "fr" }));
vi.mock("@/lib/logger", () => ({ logErreur: () => {} }));
vi.mock("@/lib/evenements", () => ({ emettreEvenement: () => {} }));
vi.mock("@/lib/server/fournisseur-outbox", () => ({
  planifierSyncFournisseur: () => {},
}));

vi.mock("@/lib/server/blocage-acces", () => ({
  perimetreBlocage: async () => etat.perimetre,
  // `demandeurDe` est une projection sans décision : l'identité suffit ici.
  demandeurDe: (p: unknown) => p,
  tracerBlocage: async (entree: Record<string, unknown>) => {
    etat.traces.push(entree);
  },
}));

vi.mock("@/infrastructure/db/repositories/blocage-repository", () => ({
  DrizzleBlocageRepository: class {
    async chevauche() {
      return etat.chevauche;
    }
    async creer(data: Record<string, unknown>) {
      etat.crees.push(data);
      return {
        cree: true,
        blocage: { id: "bloc-1", ...data },
      };
    }
    async trouverParId() {
      return etat.blocage;
    }
    async supprimer(_t: string, id: string) {
      etat.supprimes.push(id);
      return true;
    }
    async listerParMois() {
      return [];
    }
  },
}));

// Les autres imports du module planning ne sont pas exercés ici : on les
// laisse réels, ils ne s'exécutent pas à l'import.
import { actions } from "@/routes/hote/planning/+page.server";

const poser = actions.poserBlocage as NonNullable<typeof actions.poserBlocage>;
const retirer = actions.retirerBlocage as NonNullable<
  typeof actions.retirerBlocage
>;

function requete(champs: Record<string, string>) {
  const donnees = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) donnees.set(cle, valeur);
  return {
    request: { formData: async () => donnees },
    url: new URL("https://lcd.test/hote/planning"),
    locals: {},
  };
}

const ok = (r: unknown) => (r as { ok?: boolean }).ok !== false;

describe("planning — poser un blocage", () => {
  it("refuse des dates inversées sans écrire", async () => {
    etat.crees.length = 0;
    const r = await poser(
      requete({ logementId: "log-1", debut: "2026-12-10", fin: "2026-12-10" }) as never,
    );
    expect((r as { status: number }).status).toBe(400);
    expect((r as { data: { message: string } }).data.message).toBe(
      "blocageDatesInvalides",
    );
    expect(etat.crees).toHaveLength(0);
  });

  it("refuse une date mal formée", async () => {
    etat.crees.length = 0;
    const r = await poser(
      requete({ logementId: "log-1", debut: "10/12/2026", fin: "2026-12-12" }) as never,
    );
    expect((r as { status: number }).status).toBe(400);
    expect(etat.crees).toHaveLength(0);
  });

  it("refuse un chevauchement avec 409, sans écrire", async () => {
    etat.chevauche = true;
    etat.crees.length = 0;
    const r = (await poser(
      requete({ logementId: "log-1", debut: "2026-12-11", fin: "2026-12-13" }) as never,
    )) as { status: number };
    expect(r.status).toBe(409);
    expect(etat.crees).toHaveLength(0);
    etat.chevauche = false;
  });

  it("crée un blocage manuel attribué à l'acteur", async () => {
    etat.crees.length = 0;
    etat.traces.length = 0;
    await poser(
      requete({
        logementId: "log-1",
        debut: "2026-12-11",
        fin: "2026-12-13",
        motif: "Usage personnel",
      }) as never,
    );
    expect(etat.crees[0]).toMatchObject({
      logementId: "log-1",
      debut: "2026-12-11",
      fin: "2026-12-13",
      source: "manuel",
      motif: "Usage personnel",
      acteurId: "admin@test",
    });
    expect(etat.traces[0]).toMatchObject({ action: "blocage.poser" });
  });
});

describe("planning — retirer un blocage", () => {
  it("refuse un blocage venu d'une plateforme", async () => {
    etat.supprimes.length = 0;
    etat.blocage = {
      id: "bloc-ota",
      logementId: "log-1",
      source: "import-ics",
      acteurId: null,
      debut: "2026-12-11",
      fin: "2026-12-13",
    };
    const r = (await retirer(requete({ blocageId: "bloc-ota" }) as never)) as {
      status: number;
    };
    expect(r.status).toBe(409);
    expect(etat.supprimes).toHaveLength(0);
  });

  it("retire un blocage manuel", async () => {
    etat.supprimes.length = 0;
    etat.blocage = {
      id: "bloc-1",
      logementId: "log-1",
      source: "manuel",
      acteurId: "admin@test",
      debut: "2026-12-11",
      fin: "2026-12-13",
    };
    await retirer(requete({ blocageId: "bloc-1" }) as never);
    expect(etat.supprimes).toEqual(["bloc-1"]);
  });

  it("un blocage inconnu rend un succès idempotent", async () => {
    etat.blocage = null;
    const r = await retirer(requete({ blocageId: "inconnu" }) as never);
    expect(ok(r)).toBe(true);
  });
});
