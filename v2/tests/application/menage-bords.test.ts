import { describe, expect, it } from "vitest";
import type {
  ConsommablesRepository,
} from "@/application/ports/consommables-repository";
import type {
  CreerMenageData,
  EvaluerMenageData,
  MenagesRepository,
  MettreAJourMenageData,
} from "@/application/ports/menages-repository";
import {
  EnregistrerMenage,
  EvaluerMenage,
  PlanifierMenage,
} from "@/application/use-cases/menage";
import type { Menage } from "@/domain/menage";
import { LogementRepositoryMemoire } from "../helpers/logement-repository-memoire";
import { MenageReferentielRepositoryMemoire } from "../helpers/menage-referentiel-repository-memoire";
import { ReservationRepositoryMemoire } from "../helpers/reservation-repository-memoire";

class MemoireMenages implements MenagesRepository {
  items: Menage[] = [];

  async creer(data: CreerMenageData): Promise<Menage> {
    const maintenant = new Date();
    const menage: Menage = {
      id: crypto.randomUUID(),
      ...data,
      score: null,
      coutCentimes: null,
      dureeMinutes: null,
      createdAt: maintenant,
      updatedAt: maintenant,
    };
    this.items.push(menage);
    return menage;
  }
  async trouverParRef(tenantId: string, ref: string) {
    return (
      this.items.find((m) => m.tenantId === tenantId && m.ref === ref) ?? null
    );
  }
  async trouverParId(tenantId: string, id: string) {
    return (
      this.items.find((m) => m.tenantId === tenantId && m.id === id) ?? null
    );
  }
  async listerParLogement(tenantId: string, logementId: string) {
    return this.items.filter(
      (m) => m.tenantId === tenantId && m.logementId === logementId,
    );
  }
  async mettreAJour(
    tenantId: string,
    id: string,
    data: MettreAJourMenageData,
  ): Promise<Menage> {
    const menage = await this.trouverParId(tenantId, id);
    if (!menage) throw new Error("introuvable");
    Object.assign(menage, data, { updatedAt: new Date() });
    return menage;
  }
  async evaluer(
    tenantId: string,
    id: string,
    data: EvaluerMenageData,
  ): Promise<Menage> {
    const menage = await this.trouverParId(tenantId, id);
    if (!menage) throw new Error("introuvable");
    Object.assign(menage, data, { updatedAt: new Date() });
    return menage;
  }
}

const consommablesVides: ConsommablesRepository = {
  listerParLogement: async () => [],
  trouverParCode: async () => null,
  enregistrer: async () => {
    throw new Error("non utilisé");
  },
  mettreAJourStock: async () => {
    throw new Error("non utilisé");
  },
  mouvementExiste: async () => false,
  enregistrerMouvement: async () => undefined,
};

async function preparer() {
  const logements = new LogementRepositoryMemoire();
  const logement = await logements.creer({
    tenantId: "t-men0001",
    code: "log-men",
    nom: "Logement ménage",
  });
  const reservations = new ReservationRepositoryMemoire();
  const menages = new MemoireMenages();
  const referentiels = new MenageReferentielRepositoryMemoire();
  const planifier = new PlanifierMenage(
    menages,
    reservations,
    logements,
    referentiels,
  );
  return { logement, menages, planifier };
}

const base = {
  tenantId: "t-men0001",
  ref: "men-bords-1",
  date: "2026-10-25",
  notes: "Notes",
};

describe("menage — validations complémentaires", () => {
  it("refuse une référence invalide", async () => {
    const { logement, planifier } = await preparer();
    await expect(
      planifier.executer({ ...base, logementId: logement.id, ref: "x" }),
    ).rejects.toMatchObject({ code: "MENAGE_INVALIDE" });
  });

  it("refuse un logement introuvable", async () => {
    const { planifier } = await preparer();
    await expect(
      planifier.executer({ ...base, logementId: "absent" }),
    ).rejects.toMatchObject({ code: "MENAGE_INVALIDE" });
  });

  it("refuse un statut invalide à l'enregistrement", async () => {
    const { logement, menages, planifier } = await preparer();
    const menage = await planifier.executer({
      ...base,
      logementId: logement.id,
    });
    await expect(
      new EnregistrerMenage(menages, consommablesVides).executer({
        tenantId: "t-men0001",
        id: menage.id,
        statut: "inconnu",
        taches: [{ libelle: "Sols", fait: true }],
        qui: "[EMAIL_5]",
      }),
    ).rejects.toMatchObject({ code: "MENAGE_INVALIDE" });
  });

  it("refuse d'évaluer un ménage introuvable", async () => {
    const { menages } = await preparer();
    await expect(
      new EvaluerMenage(menages).executer({
        tenantId: "t-men0001",
        id: "absent",
        score: 4,
        coutCentimes: 100,
        dureeMinutes: 60,
      }),
    ).rejects.toMatchObject({ code: "MENAGE_INVALIDE" });
  });

  it("utilise les notes du ménage quand aucune note n'est fournie", async () => {
    const { logement, menages, planifier } = await preparer();
    const menage = await planifier.executer({
      ...base,
      logementId: logement.id,
    });
    const misAJour = await new EnregistrerMenage(
      menages,
      consommablesVides,
    ).executer({
      tenantId: "t-men0001",
      id: menage.id,
      statut: "planifie",
      taches: [{ libelle: "Sols", fait: false }],
      qui: "[EMAIL_5]",
    });
    expect(misAJour.notes).toBe("Notes");
  });

  it("consomme la rotation avec un auteur inconnu quand l'auteur est vide", async () => {
    const { logement, menages, planifier } = await preparer();
    const menage = await planifier.executer({
      ...base,
      logementId: logement.id,
    });
    const consomme = await new EnregistrerMenage(
      menages,
      consommablesVides,
    ).executer({
      tenantId: "t-men0001",
      id: menage.id,
      statut: "fait",
      notes: "",
      taches: [{ libelle: "Sols", fait: true }],
      qui: "   ",
    });
    expect(consomme.statut).toBe("fait");
  });
});
