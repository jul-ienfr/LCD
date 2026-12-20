import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  releve: {
    id: "rel-1",
    proprietaireId: "prop-1",
  } as { id: string; proprietaireId: string } | null,
  cree: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/server/session", () => ({
  requireRole: () => ({
    user: { id: "prop-1", email: "prop@test", role: "proprietaire" },
  }),
  tenantIdDeSession: () => "tenant-1",
}));

vi.mock("@/lib/server/langue", () => ({ langueRequete: () => "fr" }));

vi.mock(
  "@/infrastructure/db/repositories/releves-repository",
  () => ({
    DrizzleRelevesProprietairesRepository: class {
      async trouverParId() {
        return etat.releve;
      }
    },
  }),
);

vi.mock(
  "@/infrastructure/db/repositories/litiges-releves-repository",
  () => ({
    DrizzleLitigesRelevesRepository: class {
      async creer(input: Record<string, unknown>) {
        etat.cree.push(input);
        return { id: "litige-1", ...input };
      }
    },
  }),
);

vi.mock("@/infrastructure/db/client", () => ({
  withTenant: async (
    _tenantId: string,
    fn: (tx: { insert: () => { values: () => Promise<void> } }) => unknown,
  ) => fn({ insert: () => ({ values: async () => {} }) }),
}));

vi.mock("@/lib/logger", () => ({ logErreur: () => {} }));

import { actions } from "@/routes/proprio/releves/+page.server";

function requete(champs: Record<string, string>) {
  const donnees = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) donnees.set(cle, valeur);
  return { request: { formData: async () => donnees } };
}

const action = actions.contester as (
  event: ReturnType<typeof requete>,
) => Promise<unknown>;

describe("contestation d’un relevé par son propriétaire", () => {
  beforeEach(() => {
    etat.cree.length = 0;
    etat.releve = { id: "rel-1", proprietaireId: "prop-1" };
  });

  it("refuse le relevé d’un autre propriétaire", async () => {
    etat.releve = { id: "rel-1", proprietaireId: "autre" };
    const resultat = (await action(
      requete({
        releveId: "rel-1",
        motif: "commission",
        description: "Le taux ne correspond pas.",
      }),
    )) as { status?: number };
    expect(resultat.status).toBe(404);
    expect(etat.cree).toHaveLength(0);
  });

  it("crée le litige puis redirige vers la liste", async () => {
    await expect(
      action(
        requete({
          releveId: "rel-1",
          motif: "commission",
          description: "Le taux ne correspond pas.",
        }),
      ),
    ).rejects.toMatchObject({ status: 303 });
    expect(etat.cree[0]).toMatchObject({
      tenantId: "tenant-1",
      releveId: "rel-1",
      proprietaireId: "prop-1",
      motif: "commission",
      description: "Le taux ne correspond pas.",
    });
  });

  it("refuse une description vide sans créer de litige", async () => {
    const resultat = (await action(
      requete({
        releveId: "rel-1",
        motif: "commission",
        description: " ",
      }),
    )) as { status?: number };
    expect(resultat.status).toBe(400);
    expect(etat.cree).toHaveLength(0);
  });
});