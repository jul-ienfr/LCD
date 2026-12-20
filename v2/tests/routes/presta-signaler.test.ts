import { beforeEach, describe, expect, it, vi } from "vitest";

const etat = vi.hoisted(() => ({
  mission: {
    id: "mission-1",
    logementId: "log-1",
    reservationId: "resa-1",
    assignedUserId: "presta-1",
    ref: "MIS-1",
    statut: "planifiee",
  } as Record<string, unknown> | null,
  tickets: [] as Array<Record<string, unknown>>,
}));

vi.mock("@/lib/server/session", () => ({
  requireRole: () => ({
    user: { id: "presta-1", email: "presta@test", role: "presta" },
  }),
  tenantIdDeSession: () => "tenant-1",
}));

vi.mock("@/lib/server/langue", () => ({ langueRequete: () => "fr" }));
vi.mock("@/lib/logger", () => ({ logErreur: () => {} }));
vi.mock("@/lib/evenements", () => ({ emettreEvenement: async () => {} }));

vi.mock(
  "@/infrastructure/db/repositories/mission-repository",
  () => ({
    DrizzleMissionRepository: class {
      async trouverParId() {
        return etat.mission;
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

import { actions } from "@/routes/presta/+page.server";

function requete(champs: Record<string, string>) {
  const donnees = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) donnees.set(cle, valeur);
  return { request: { formData: async () => donnees } };
}

const action = actions.signaler as (
  event: ReturnType<typeof requete>,
) => Promise<unknown>;

describe("signalement d’un problème par un intervenant", () => {
  beforeEach(() => {
    etat.tickets.length = 0;
    etat.mission = {
      id: "mission-1",
      logementId: "log-1",
      reservationId: "resa-1",
      assignedUserId: "presta-1",
      ref: "MIS-1",
      statut: "planifiee",
    };
  });

  it("crée un ticket rattaché au logement de la mission", async () => {
    await expect(
      action(
        requete({
          missionId: "mission-1",
          sujet: "Fuite sous l’évier",
          priorite: "haute",
          message: "Il y a de l’eau sous l’évier de la cuisine.",
        }),
      ),
    ).rejects.toMatchObject({ status: 303 });

    expect(etat.tickets[0]).toMatchObject({
      tenantId: "tenant-1",
      logementId: "log-1",
      reservationId: "resa-1",
      sujet: "Fuite sous l’évier",
      priorite: "haute",
      auteurLabel: "presta@test",
    });
  });

  it("refuse une mission attribuée à un autre intervenant", async () => {
    etat.mission = {
      ...etat.mission!,
      assignedUserId: "autre",
    };
    const resultat = (await action(
      requete({
        missionId: "mission-1",
        sujet: "Fuite sous l’évier",
        priorite: "haute",
        message: "Il y a de l’eau sous l’évier.",
      }),
    )) as { status?: number };
    expect(resultat.status).toBe(400);
    expect(etat.tickets).toHaveLength(0);
  });

  it("refuse un signalement sans description", async () => {
    const resultat = (await action(
      requete({
        missionId: "mission-1",
        sujet: "Fuite",
        priorite: "haute",
        message: "",
      }),
    )) as { status?: number };
    expect(resultat.status).toBe(400);
    expect(etat.tickets).toHaveLength(0);
  });
});