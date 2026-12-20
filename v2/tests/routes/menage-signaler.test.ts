import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  menage: {
    id: "men-1",
    ref: "MEN-1",
    logementId: "log-1",
    reservationId: "resa-1",
  } as Record<string, unknown> | null,
  tickets: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/server/session", () => ({
  requireRole: () => ({
    user: { id: "staff-1", email: "staff@test", role: "hote" },
  }),
  tenantIdDeSession: () => "tenant-1",
}));

vi.mock("@/lib/server/langue", () => ({ langueRequete: () => "fr" }));
vi.mock("@/lib/logger", () => ({ logErreur: () => {} }));
vi.mock("@/lib/evenements", () => ({ emettreEvenement: async () => {} }));

vi.mock(
  "@/infrastructure/db/repositories/menages-repository",
  () => ({
    DrizzleMenagesRepository: class {
      async trouverParId() {
        return etat.menage;
      }
    },
  }),
);

vi.mock(
  "@/infrastructure/db/repositories/ticket-repository",
  () => ({
    DrizzleTicketRepository: class {
      async creer(data: Record<string, unknown>) {
        etat.tickets.push(data);
        return {
          ticket: { id: "ticket-1", ref: data.ref },
          message: { id: "message-1" },
        };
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

import { actions } from "@/routes/hote/menage/[id]/+page.server";

function requete(champs: Record<string, string>) {
  const donnees = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) donnees.set(cle, valeur);
  return { request: { formData: async () => donnees } };
}

const action = actions.signaler as unknown as (
  event: ReturnType<typeof requete>,
) => Promise<unknown>;

describe("signalement depuis une fiche ménage", () => {
  beforeEach(() => {
    etat.tickets.length = 0;
    etat.menage = {
      id: "men-1",
      ref: "MEN-1",
      logementId: "log-1",
      reservationId: "resa-1",
    };
  });

  it("crée un ticket rattaché au logement et au séjour du ménage", async () => {
    await expect(
      action(
        requete({
          id: "men-1",
          sujet: "Ampoule cassée",
          priorite: "normale",
          message: "L’ampoule du salon est cassée.",
        }),
      ),
    ).rejects.toMatchObject({ status: 303 });

    expect(etat.tickets[0]).toMatchObject({
      tenantId: "tenant-1",
      logementId: "log-1",
      reservationId: "resa-1",
      sujet: "Ampoule cassée",
      priorite: "normale",
      auteurLabel: "staff@test",
    });
  });

  it("refuse un ménage introuvable", async () => {
    etat.menage = null;
    await expect(
      action(
        requete({
          id: "absent",
          sujet: "Ampoule cassée",
          priorite: "normale",
          message: "L’ampoule du salon est cassée.",
        }),
      ),
    ).rejects.toMatchObject({ status: 404 });
    expect(etat.tickets).toHaveLength(0);
  });
});