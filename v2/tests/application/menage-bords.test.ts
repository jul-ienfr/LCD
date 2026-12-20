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
  async listerParPeriode(
    tenantId: string,
    debut: string,
    fin: string,
    logementIds?: readonly string[],
  ) {
    return this.items.filter((m) => {
      const date = String(m.date);
      return (
        m.tenantId === tenantId &&
        date >= debut &&
        date <= fin &&
        (!logementIds || logementIds.includes(m.logementId))
      );
    });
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
  return { logement, menages, planifier, reservations, logements };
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

  it("accepte un ménage lié planifié un autre jour, sans refuser", async () => {
    const { logement, planifier, reservations } = await preparer();
    const sejour = await reservations.creer({
      tenantId: "t-men0001",
      logementId: logement.id,
      ref: "resa-men-1",
      voyageurs: 2,
      debut: "2026-10-20",
      fin: "2026-10-25",
      montantCentimes: 50_000,
    });

    const menage = await planifier.executer({
      ...base,
      logementId: logement.id,
      reservationId: sejour.id,
      date: "2026-10-24",
    });
    expect(menage.date).toBe("2026-10-24");
  });

  it("valide un ménage tardif mais déclare le problème", async () => {
    const { logement, menages, planifier, reservations, logements } =
      await preparer();
    const menage = await planifier.executer({
      ...base,
      logementId: logement.id,
    });

    const resultat = await new EnregistrerMenage(
      menages,
      consommablesVides,
      reservations,
      logements,
    ).executer({
      tenantId: "t-men0001",
      id: menage.id,
      statut: "fait",
      taches: [{ libelle: "Sols", fait: true }],
      qui: "[EMAIL_5]",
      maintenant: new Date("2026-10-26T10:00:00Z"),
    });
    expect(resultat.statut).toBe("fait");
    expect(resultat.probleme).toContain("après la date prévue");
    expect(resultat.faitLe?.toISOString()).toBe("2026-10-26T10:00:00.000Z");
  });

  it("refuse la validation après le check-in du voyageur suivant le même jour", async () => {
    const { logement, menages, planifier, reservations, logements } =
      await preparer();
    logement.checkinHeure = "15:00";
    const sejour = await reservations.creer({
      tenantId: "t-men0001",
      logementId: logement.id,
      ref: "resa-men-2",
      voyageurs: 2,
      debut: "2026-10-20",
      fin: "2026-10-25",
      montantCentimes: 50_000,
    });
    await reservations.creer({
      tenantId: "t-men0001",
      logementId: logement.id,
      ref: "resa-men-3",
      voyageurs: 2,
      debut: "2026-10-25",
      fin: "2026-10-28",
      montantCentimes: 50_000,
    });
    const menage = await planifier.executer({
      ...base,
      logementId: logement.id,
      reservationId: sejour.id,
    });
    const enregistrer = new EnregistrerMenage(
      menages,
      consommablesVides,
      reservations,
      logements,
    );

    const tardif = await enregistrer.executer({
      tenantId: "t-men0001",
      id: menage.id,
      statut: "fait",
      taches: [{ libelle: "Sols", fait: true }],
      qui: "[EMAIL_5]",
      maintenant: new Date("2026-10-25T14:00:00Z"),
    });
    expect(tardif.statut).toBe("fait");
    expect(tardif.probleme).toContain("check-in");

    const menage2 = await planifier.executer({
      ...base,
      ref: "men-bords-2",
      logementId: logement.id,
      reservationId: sejour.id,
    });
    const valide = await enregistrer.executer({
      tenantId: "t-men0001",
      id: menage2.id,
      statut: "fait",
      taches: [{ libelle: "Sols", fait: true }],
      qui: "[EMAIL_5]",
      maintenant: new Date("2026-10-25T08:00:00Z"),
    });
    expect(valide.statut).toBe("fait");
    expect(valide.probleme).toBeNull();
  });

  it("signale un voyageur déjà présent avant la date du ménage", async () => {
    const { logement, menages, planifier, reservations, logements } =
      await preparer();
    await reservations.creer({
      tenantId: "t-men0001",
      logementId: logement.id,
      ref: "resa-men-4",
      voyageurs: 2,
      debut: "2026-10-24",
      fin: "2026-10-27",
      montantCentimes: 50_000,
    });
    const menage = await planifier.executer({
      ...base,
      logementId: logement.id,
    });
    const resultat = await new EnregistrerMenage(
      menages,
      consommablesVides,
      reservations,
      logements,
    ).executer({
      tenantId: "t-men0001",
      id: menage.id,
      statut: "fait",
      taches: [{ libelle: "Sols", fait: true }],
      qui: "[EMAIL_5]",
      maintenant: new Date("2026-10-25T10:00:00Z"),
    });
    expect(resultat.probleme).toContain("déjà dans le logement");
  });
});

describe("ménage — heure de check-in illisible", () => {
  it("ne bloque pas quand l'heure est invalide ou absente", async () => {
    const { logement, menages, planifier, reservations, logements } = await preparer();
    const sejour = await reservations.creer({
      tenantId: "t-men0001",
      logementId: logement.id,
      ref: "resa-men-5",
      voyageurs: 2,
      debut: "2026-10-20",
      fin: "2026-10-25",
      montantCentimes: 50_000,
    });
    await reservations.creer({
      tenantId: "t-men0001",
      logementId: logement.id,
      ref: "resa-men-6",
      voyageurs: 2,
      debut: "2026-10-25",
      fin: "2026-10-28",
      montantCentimes: 50_000,
    });
    const menage = await planifier.executer({
      ...base,
      logementId: logement.id,
      reservationId: sejour.id,
    });
    logement.checkinHeure = "25:99" as never;
    const invalide = await new EnregistrerMenage(menages, consommablesVides, reservations, logements).executer({
      tenantId: "t-men0001",
      id: menage.id,
      statut: "fait",
      taches: [{ libelle: "Sols", fait: true }],
      qui: "[EMAIL_5]",
      maintenant: new Date("2026-10-25T14:00:00Z"),
    });
    expect(invalide.probleme).toBeNull();

    const menage2 = await planifier.executer({
      ...base,
      ref: "men-bords-3",
      logementId: logement.id,
      reservationId: sejour.id,
    });
    logement.checkinHeure = undefined as never;
    const absente = await new EnregistrerMenage(menages, consommablesVides, reservations, logements).executer({
      tenantId: "t-men0001",
      id: menage2.id,
      statut: "fait",
      taches: [{ libelle: "Sols", fait: true }],
      qui: "[EMAIL_5]",
      maintenant: new Date("2026-10-25T14:00:00Z"),
    });
    expect(absente.probleme).toBeNull();
  });
});
