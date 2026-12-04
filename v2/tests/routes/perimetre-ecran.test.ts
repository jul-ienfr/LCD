/**
 * Écran /hote/perimetre — câblage des actions.
 *
 * Ce qui est vérifié ici, et pas dans le domaine :
 *  - un administrateur ne peut pas être restreint (ni par lui-même, ni par un
 *    collègue) ;
 *  - retirer un droit exige la seconde étape de confirmation ;
 *  - la portée d'un compte ordinaire s'écrit bien.
 */

import { describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  comptes: [
    { id: "u-admin", name: "Admin", email: "admin@test", role: "admin", actif: true },
    { id: "u-hote", name: "Hôte", email: "hote@test", role: "hote", actif: true },
  ],
  groupes: [
    {
      id: "g1",
      nom: "Équipe A",
      description: null,
      actif: true,
      createdAt: new Date("2026-01-01"),
      membres: ["u-hote"],
      logements: [{ logementId: "log-1", niveau: "lecture" }],
    },
  ],
  porteesReelles: [{ userId: "u-hote", portee: "restreinte" }],
  attributions: [{ userId: "u-hote", logementId: "log-1", niveau: "gestion" }],
  portees: [] as Array<{ userId: string; portee: string }>,
  retires: [] as Array<{ userId: string; logementId: string }>,
  utilisateurs: {
    "u-admin": { id: "u-admin", role: "admin", email: "admin@test" },
    "u-hote": { id: "u-hote", role: "hote", email: "hote@test" },
  } as Record<string, { id: string; role: string; email: string }>,
}));

vi.mock("@/lib/server/session", () => ({
  requireRole: () => ({
    user: { email: "admin@test", id: "u-admin", role: "admin" },
  }),
  tenantIdDeSession: () => "tenant-1",
  estSuperAdmin: () => false,
}));

vi.mock("@/lib/server/langue", () => ({ langueRequete: () => "fr" }));
vi.mock("@/lib/logger", () => ({ logErreur: () => {} }));

vi.mock("@/infrastructure/db/client", () => ({
  withTenant: async (_tenantId: string, fn: (tx: unknown) => unknown) =>
    fn({
      insert: () => ({ values: async () => undefined }),
    }),
}));

vi.mock("@/infrastructure/db/schema", () => ({ auditLogs: {} }));

vi.mock("@/infrastructure/db/repositories/user-repository", () => ({
  DrizzleUserRepository: class {
    async trouverParId(_tenantId: string, id: string) {
      return etat.utilisateurs[id] ?? null;
    }
    async listerParTenant() {
      return etat.comptes;
    }
  },
}));

vi.mock("@/infrastructure/db/repositories/logement-repository", () => ({
  DrizzleLogementRepository: class {
    async listerParTenant() {
      return [{ id: "log-1", nom: "Villa", code: "V1" }];
    }
    async trouverParId(_tenantId: string, id: string) {
      return id === "log-1" ? { id: "log-1", nom: "Villa", code: "V1" } : null;
    }
  },
}));

vi.mock("@/infrastructure/db/repositories/perimetre-repository", () => ({
  DrizzlePerimetreRepository: class {
    async listerGroupes() {
      return etat.groupes;
    }
    async listerPortees() {
      return etat.porteesReelles;
    }
    async listerAttributions() {
      return etat.attributions;
    }
    async definirPortee(
      _tenantId: string,
      userId: string,
      portee: string,
    ) {
      etat.portees.push({ userId, portee });
    }
    async retirerAttribution(
      _tenantId: string,
      userId: string,
      logementId: string,
    ) {
      etat.retires.push({ userId, logementId });
    }
  },
}));

import { actions, load } from "@/routes/hote/perimetre/+page.server";

const portee = actions.portee as NonNullable<typeof actions.portee>;
const retirer = actions.retirer as NonNullable<typeof actions.retirer>;
const attribuer = actions.attribuer as NonNullable<typeof actions.attribuer>;

function requete(champs: Record<string, string>) {
  const donnees = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) donnees.set(cle, valeur);
  return {
    request: { formData: async () => donnees },
    url: new URL("https://lcd.test/hote/perimetre"),
    locals: {},
  };
}

describe("/hote/perimetre — chargement", () => {
  it("rend les droits directs, les droits de groupe et la portée", async () => {
    const donnees = (await load({
      url: new URL("https://lcd.test/hote/perimetre"),
      locals: {},
    } as never)) as {
      comptes: Array<{
        id: string;
        portee: string;
        droits: Array<{ logement: string; niveau: string }>;
        viaGroupes: Array<{ groupe: string }>;
      }>;
      groupes: Array<{ nom: string; membres: Array<{ nom: string }> }>;
    };

    const hote = donnees.comptes.find((compte) => compte.id === "u-hote");
    expect(hote?.portee).toBe("restreinte");
    expect(hote?.droits).toEqual([
      { logementId: "log-1", niveau: "gestion", logement: "Villa" },
    ]);
    expect(hote?.viaGroupes).toEqual([
      { logementId: "log-1", niveau: "lecture", groupe: "Équipe A", logement: "Villa" },
    ]);
    expect(donnees.groupes[0]?.membres[0]?.nom).toBe("Hôte");
  });
});

describe("/hote/perimetre — portée d'un compte", () => {
  it("enregistre la portée d'un compte ordinaire", async () => {
    etat.portees.length = 0;
    await expect(
      portee(
        requete({ userId: "u-hote", portee: "restreinte" }) as never,
      ),
    ).rejects.toMatchObject({ status: 303 });
    expect(etat.portees).toEqual([
      { userId: "u-hote", portee: "restreinte" },
    ]);
  });

  it("refuse de restreindre un administrateur, sans rien écrire", async () => {
    etat.portees.length = 0;
    const r = (await portee(
      requete({ userId: "u-admin", portee: "restreinte" }) as never,
    )) as { status: number };
    expect(r.status).toBe(400);
    expect(etat.portees).toHaveLength(0);
  });

  it("refuse une portée inconnue", async () => {
    const r = (await portee(
      requete({ userId: "u-hote", portee: "totale" }) as never,
    )) as { status: number };
    expect(r.status).toBe(400);
  });
});

describe("/hote/perimetre — attribution d'un droit", () => {
  it("refuse un compte inconnu de cet espace", async () => {
    const r = (await attribuer(
      requete({ userId: "u-etranger", logementId: "log-1" }) as never,
    )) as { status: number };
    expect(r.status).toBe(404);
  });

  it("refuse un logement inconnu de cet espace", async () => {
    const r = (await attribuer(
      requete({ userId: "u-hote", logementId: "log-etranger" }) as never,
    )) as { status: number };
    expect(r.status).toBe(404);
  });
});

describe("/hote/perimetre — retrait d'un droit", () => {
  it("exige la seconde étape de confirmation", async () => {
    etat.retires.length = 0;
    await expect(
      retirer(
        requete({ userId: "u-hote", logementId: "log-1" }) as never,
      ),
    ).rejects.toMatchObject({ status: 303 });
    expect(etat.retires).toHaveLength(0);
  });

  it("retire le droit quand la confirmation est fournie", async () => {
    etat.retires.length = 0;
    await expect(
      retirer(
        requete({
          userId: "u-hote",
          logementId: "log-1",
          confirmation: "retirer",
        }) as never,
      ),
    ).rejects.toMatchObject({ status: 303 });
    expect(etat.retires).toEqual([{ userId: "u-hote", logementId: "log-1" }]);
  });
});