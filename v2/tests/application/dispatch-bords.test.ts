import { describe, expect, it } from "vitest";
import type {
  CreerDispatchData,
  DispatchRepository,
} from "@/application/ports/dispatch-repository";
import type { UserRepository, UtilisateurTenant } from "@/application/ports/user-repository";
import {
  ProposerDispatch,
  RepondreDispatch,
  RetirerDispatch,
} from "@/application/use-cases/dispatch";
import { dispatchActif, type Dispatch, type StatutDispatch } from "@/domain/dispatch";
import { MissionRepositoryMemoire } from "../helpers/mission-repository-memoire";

/**
 * Dispatch — refus de prestataire, mission close, retrait et acceptation
 * (couverture 100 %, FR-030 et FR-049).
 */

class MemoireDispatchs implements DispatchRepository {
  items: Dispatch[] = [];

  async creer(data: CreerDispatchData): Promise<Dispatch> {
    const dispatch: Dispatch = {
      id: crypto.randomUUID(),
      ...data,
      statut: "proposee",
      createdAt: new Date(),
      reponduAt: null,
    };
    this.items.push(dispatch);
    return dispatch;
  }
  async trouverParRef(tenantId: string, ref: string) {
    return this.items.find((d) => d.tenantId === tenantId && d.ref === ref) ?? null;
  }
  async trouverParId(tenantId: string, id: string) {
    return this.items.find((d) => d.tenantId === tenantId && d.id === id) ?? null;
  }
  async trouverActifParMission(tenantId: string, missionId: string) {
    return (
      this.items.find(
        (d) =>
          d.tenantId === tenantId &&
          d.missionId === missionId &&
          dispatchActif(d.statut),
      ) ?? null
    );
  }
  async listerParTenant(tenantId: string) {
    return this.items.filter((d) => d.tenantId === tenantId);
  }
  async listerParPrestataire(tenantId: string, prestataireId: string) {
    return this.items.filter(
      (d) => d.tenantId === tenantId && d.prestataireId === prestataireId,
    );
  }
  async mettreAJourStatut(
    tenantId: string,
    id: string,
    statut: StatutDispatch,
    reponduAt: Date | null,
  ) {
    const dispatch = await this.trouverParId(tenantId, id);
    if (!dispatch) throw new Error("introuvable");
    dispatch.statut = statut;
    dispatch.reponduAt = reponduAt;
    return dispatch;
  }
}

/** Utilisateurs en mémoire, pilotés directement par le test. */
function annuaireUtilisateurs(utilisateurs: UtilisateurTenant[]): UserRepository {
  return {
    async trouverParId(tenantId: string, id: string) {
      return (
        utilisateurs.find((u) => u.tenantId === tenantId && u.id === id) ?? null
      );
    },
  } as unknown as UserRepository;
}

async function preparer() {
  const missions = new MissionRepositoryMemoire();
  const mission = await missions.creer({
    tenantId: "t1",
    logementId: "l1",
    reservationId: null,
    assignedUserId: "u-old",
    ref: "MIS-2026-0001",
    type: "menage",
    date: "2026-11-02",
    heure: "10:00",
    notes: null,
  });
  const dispatches = new MemoireDispatchs();
  return { missions, mission, dispatches };
}

const base = {
  tenantId: "t1",
  prestataireId: "u-presta",
  ref: "DSP-2026-0001",
  message: "Créneau 8 h",
};

const presta = (surcharge: Partial<UtilisateurTenant> = {}): UtilisateurTenant => ({
  id: "u-presta",
  tenantId: "t1",
  email: "presta@lcd.test",
  name: "Ada",
  role: "presta",
  actif: true,
  rcExpireLe: "2099-01-01",
  ...surcharge,
});

describe("dispatch — vérification du prestataire", () => {
  it("refuse un prestataire introuvable, inactif ou d'un autre rôle", async () => {
    for (const liste of [
      [],
      [presta({ actif: false })],
      [presta({ role: "hote" })],
    ]) {
      const { mission, dispatches, missions } = await preparer();
      const proposer = new ProposerDispatch(
        dispatches,
        missions,
        annuaireUtilisateurs(liste),
      );
      await expect(
        proposer.executer({ ...base, missionId: mission.id }),
      ).rejects.toThrow("introuvable ou inactif");
    }
  });

  it("refuse un prestataire dont la RC professionnelle est expirée ou absente", async () => {
    for (const rcExpireLe of ["2020-01-01", null]) {
      const { mission, dispatches, missions } = await preparer();
      const proposer = new ProposerDispatch(
        dispatches,
        missions,
        annuaireUtilisateurs([presta({ rcExpireLe })]),
      );
      await expect(
        proposer.executer({ ...base, missionId: mission.id }),
      ).rejects.toThrow("RC professionnelle");
    }
  });

  it("accepte un prestataire actif avec une RC valide", async () => {
    const { mission, dispatches, missions } = await preparer();
    const proposer = new ProposerDispatch(
      dispatches,
      missions,
      annuaireUtilisateurs([presta()]),
    );
    const dispatch = await proposer.executer({ ...base, missionId: mission.id });
    expect(dispatch.statut).toBe("proposee");
  });

  it("refuse une mission introuvable et une mission annulée", async () => {
    const { mission, dispatches, missions } = await preparer();
    const proposer = new ProposerDispatch(dispatches, missions);
    await expect(
      proposer.executer({ ...base, missionId: "inconnue" }),
    ).rejects.toThrow("introuvable");

    await missions.changerStatut("t1", mission.id, "annulee");
    await expect(
      proposer.executer({ ...base, missionId: mission.id }),
    ).rejects.toThrow("plus dispatchable");
  });

  it("refuse une référence invalide et un prestataire vide", async () => {
    const { mission, dispatches, missions } = await preparer();
    const proposer = new ProposerDispatch(dispatches, missions);
    await expect(
      proposer.executer({ ...base, ref: "!!", missionId: mission.id }),
    ).rejects.toThrow("référence est invalide");
    await expect(
      proposer.executer({ ...base, prestataireId: "   ", missionId: mission.id }),
    ).rejects.toThrow("Choisissez un prestataire");
  });
});

describe("dispatch — annuaire et acceptation", () => {
  it("refuse un profil absent de l'annuaire", async () => {
    const { mission, dispatches, missions } = await preparer();
    const proposer = new ProposerDispatch(
      dispatches,
      missions,
      undefined,
      { async trouver() { return null; } } as never,
      { async trouverParId() { return null; } } as never,
    );
    await expect(
      proposer.executer({ ...base, missionId: mission.id }),
    ).rejects.toThrow("introuvable ou inactif");
  });

  it("accepte un profil compatible quand le logement est introuvable", async () => {
    const { mission, dispatches, missions } = await preparer();
    const proposer = new ProposerDispatch(
      dispatches,
      missions,
      undefined,
      {
        async trouver() {
          return {
            userId: "u-presta",
            tenantId: "t1",
            nom: "Ada",
            email: "ada@lcd.test",
            telephone: null,
            specialites: ["menage"],
            tarifHoraireCentimes: null,
            zones: [],
            rcExpireLe: "2099-01-01",
            actif: true,
          };
        },
      } as never,
      { async trouverParId() { return null; } } as never,
    );
    const dispatch = await proposer.executer({ ...base, missionId: mission.id });
    expect(dispatch.statut).toBe("proposee");
  });

  it("refuse l'acceptation d'un prestataire sans RC valide", async () => {
    const { mission, dispatches, missions } = await preparer();
    const dispatch = await new ProposerDispatch(dispatches, missions).executer({
      ...base,
      missionId: mission.id,
    });
    const repondre = new RepondreDispatch(
      dispatches,
      missions,
      annuaireUtilisateurs([presta({ rcExpireLe: "2020-01-01" })]),
    );
    await expect(
      repondre.executer({ tenantId: "t1", id: dispatch.id, decision: "accepter" }),
    ).rejects.toThrow("RC professionnelle");
  });

  it("refuse l'acceptation quand la mission a disparu", async () => {
    const { mission, dispatches, missions } = await preparer();
    const dispatch = await new ProposerDispatch(dispatches, missions).executer({
      ...base,
      missionId: mission.id,
    });
    const repondre = new RepondreDispatch(
      dispatches,
      { async trouverParId() { return null; }, async assigner() {} } as never,
      annuaireUtilisateurs([presta()]),
    );
    await expect(
      repondre.executer({ tenantId: "t1", id: dispatch.id, decision: "accepter" }),
    ).rejects.toThrow("mission est introuvable");
  });

  it("refuse une réponse à une offre inconnue et un retrait inconnu", async () => {
    const { dispatches, missions } = await preparer();
    await expect(
      new RepondreDispatch(dispatches, missions).executer({
        tenantId: "t1",
        id: "inconnu",
        decision: "refuser",
      }),
    ).rejects.toThrow("offre est introuvable");
    await expect(
      new RetirerDispatch(dispatches).executer("t1", "inconnu"),
    ).rejects.toThrow("offre est introuvable");
  });

  it("accepte une proposition sans message et sans logements injectés", async () => {
    const { mission, dispatches, missions } = await preparer();
    const proposer = new ProposerDispatch(
      dispatches,
      missions,
      undefined,
      {
        async trouver() {
          return {
            userId: "u-presta",
            tenantId: "t1",
            nom: "Ada",
            email: "[EMAIL_8]",
            telephone: null,
            specialites: ["menage"],
            tarifHoraireCentimes: null,
            zones: [],
            rcExpireLe: "2099-01-01",
            actif: true,
          };
        },
      } as never,
    );
    const dispatch = await proposer.executer({
      tenantId: "t1",
      prestataireId: "u-presta",
      ref: "DSP-2026-0009",
      missionId: mission.id,
    });
    expect(dispatch.message).toBe("");
  });
});