import { describe, expect, it } from "vitest";
import type {
  CreerMenageData,
  EvaluerMenageData,
  MenagesRepository,
  MettreAJourMenageData,
} from "@/application/ports/menages-repository";
import type { ConsommablesRepository } from "@/application/ports/consommables-repository";
import {
  EnregistrerMenage,
  EvaluerMenage,
  PlanifierMenage,
} from "@/application/use-cases/menage";
import type { Menage } from "@/domain/menage";
import type {
  Consommable,
  ConsommableInput,
  MouvementStock,
} from "@/domain/stocks";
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

class MemoireConsommables implements ConsommablesRepository {
  items: Consommable[] = [];
  mouvements: Omit<MouvementStock, "id">[] = [];

  async listerParLogement(tenantId: string, logementId: string) {
    return this.items.filter(
      (c) => c.tenantId === tenantId && c.logementId === logementId,
    );
  }
  async trouverParCode(tenantId: string, logementId: string, code: string) {
    return (
      this.items.find(
        (c) =>
          c.tenantId === tenantId &&
          c.logementId === logementId &&
          c.code === code,
      ) ?? null
    );
  }
  async enregistrer(input: ConsommableInput) {
    const cree: Consommable = { ...input, id: input.id ?? crypto.randomUUID() };
    this.items.push(cree);
    return cree;
  }
  async mettreAJourStock(tenantId: string, id: string, stock: number) {
    const item = this.items.find((c) => c.tenantId === tenantId && c.id === id);
    if (!item) throw new Error("introuvable");
    item.stock = stock;
    return item;
  }
  async mouvementExiste(tenantId: string, ref: string) {
    return this.mouvements.some(
      (m) => m.tenantId === tenantId && m.ref === ref,
    );
  }
  async enregistrerMouvement(mouvement: Omit<MouvementStock, "id">) {
    this.mouvements.push(mouvement);
  }
}

async function preparer() {
  const logements = new LogementRepositoryMemoire();
  const logement = await logements.creer({
    tenantId: "t1",
    code: "log1",
    nom: "Logement 1",
  });
  const autre = await logements.creer({
    tenantId: "t1",
    code: "log2",
    nom: "Logement 2",
  });
  const reservations = new ReservationRepositoryMemoire();
  const sejour = await reservations.creer({
    tenantId: "t1",
    logementId: logement.id,
    ref: "resa-1",
    voyageurs: 2,
    debut: "2026-10-20",
    fin: "2026-10-25",
    montantCentimes: 50_000,
  });
  const sejourAutre = await reservations.creer({
    tenantId: "t1",
    logementId: autre.id,
    ref: "resa-2",
    voyageurs: 2,
    debut: "2026-10-20",
    fin: "2026-10-25",
    montantCentimes: 50_000,
  });
  const menages = new MemoireMenages();
  const consommables = new MemoireConsommables();
  const referentiels = new MenageReferentielRepositoryMemoire();
  await consommables.enregistrer({
    tenantId: "t1",
    logementId: logement.id,
    code: "savon",
    label: "Savon",
    stock: 10,
    unite: "unité",
    seuil: 2,
    cible: 10,
    consoRotation: 2,
  });
  const planifier = new PlanifierMenage(
    menages,
    reservations,
    logements,
    referentiels,
  );
  const enregistrer = new EnregistrerMenage(menages, consommables);
  const evaluer = new EvaluerMenage(menages);
  return {
    logement,
    sejour,
    sejourAutre,
    menages,
    consommables,
    referentiels,
    planifier,
    enregistrer,
    evaluer,
  };
}

const base = {
  tenantId: "t1",
  ref: "men-1",
  date: "2026-10-25",
  notes: "  Draps propres  ",
};

describe("cas d'usage ménage", () => {
  it("planifie un ménage lié à un séjour avec la checklist par défaut", async () => {
    const { logement, sejour, menages, planifier } = await preparer();
    const menage = await planifier.executer({
      ...base,
      logementId: logement.id,
      reservationId: sejour.id,
    });

    expect(menage.statut).toBe("planifie");
    expect(menage.notes).toBe("Draps propres");
    expect(menage.reservationId).toBe(sejour.id);
    expect(menage.taches.length).toBeGreaterThan(0);
    expect(menages.items).toHaveLength(1);
  });

  it("part du référentiel du logement quand il existe (FR-035)", async () => {
    const { logement, menages, referentiels, planifier } = await preparer();
    referentiels.definir("t1", logement.id, [
      { piece: "Cuisine", taches: ["Sols", "Four"] },
      { piece: "Sanitaires", taches: ["WC"] },
    ]);

    const menage = await planifier.executer({
      ...base,
      logementId: logement.id,
    });

    expect(menage.taches).toEqual([
      { piece: "Cuisine", libelle: "Sols", fait: false },
      { piece: "Cuisine", libelle: "Four", fait: false },
      { piece: "Sanitaires", libelle: "WC", fait: false },
    ]);
    // La checklist est une copie : le modèle du logement n'est pas modifié.
    expect(referentiels.ecritures).toHaveLength(0);
    expect(menages.items).toHaveLength(1);
  });

  it("est idempotent sur la référence", async () => {
    const { logement, menages, planifier } = await preparer();
    const premier = await planifier.executer({
      ...base,
      logementId: logement.id,
    });
    const second = await planifier.executer({
      ...base,
      logementId: logement.id,
      date: "2026-10-26",
    });

    expect(second.id).toBe(premier.id);
    expect(second.date).toBe("2026-10-25");
    expect(menages.items).toHaveLength(1);
  });

  it("refuse un séjour d’un autre logement", async () => {
    const { logement, sejourAutre, menages, planifier } = await preparer();
    await expect(
      planifier.executer({
        ...base,
        logementId: logement.id,
        reservationId: sejourAutre.id,
      }),
    ).rejects.toMatchObject({ code: "MENAGE_INVALIDE" });
    expect(menages.items).toHaveLength(0);
  });

  it("consomme la rotation une seule fois au passage à « fait »", async () => {
    const { logement, sejour, consommables, planifier, enregistrer } =
      await preparer();
    const menage = await planifier.executer({
      ...base,
      logementId: logement.id,
      reservationId: sejour.id,
    });

    const fait = await enregistrer.executer({
      tenantId: "t1",
      id: menage.id,
      statut: "fait",
      notes: "",
      taches: menage.taches.map((t) => ({ ...t, fait: true })),
      qui: "menage@lcd.test",
    });
    expect(fait.statut).toBe("fait");
    expect(consommables.items[0]?.stock).toBe(8);
    expect(consommables.mouvements).toHaveLength(1);
    expect(consommables.mouvements[0]?.ref).toBe(`menage-${menage.ref}:savon`);

    await enregistrer.executer({
      tenantId: "t1",
      id: menage.id,
      statut: "fait",
      notes: "",
      taches: fait.taches,
      qui: "menage@lcd.test",
    });
    expect(consommables.items[0]?.stock).toBe(8);
    expect(consommables.mouvements).toHaveLength(1);
  });

  it("refuse un ménage inconnu et une checklist vide", async () => {
    const { logement, planifier, enregistrer } = await preparer();
    await expect(
      enregistrer.executer({
        tenantId: "t1",
        id: "inconnu",
        statut: "fait",
        taches: [{ libelle: "Sols", fait: true }],
        qui: "menage@lcd.test",
      }),
    ).rejects.toMatchObject({ code: "MENAGE_INVALIDE" });

    const menage = await planifier.executer({
      ...base,
      logementId: logement.id,
    });
    await expect(
      enregistrer.executer({
        tenantId: "t1",
        id: menage.id,
        statut: "planifie",
        taches: [],
        qui: "menage@lcd.test",
      }),
    ).rejects.toMatchObject({ code: "MENAGE_INVALIDE" });
  });

  it("évalue une rotation terminée et refuse un ménage planifié", async () => {
    const { logement, planifier, enregistrer, evaluer } = await preparer();
    const menage = await planifier.executer({
      ...base,
      logementId: logement.id,
    });

    await expect(
      evaluer.executer({
        tenantId: "t1",
        id: menage.id,
        score: 4,
        coutCentimes: 4500,
        dureeMinutes: 90,
      }),
    ).rejects.toMatchObject({ code: "MENAGE_INVALIDE" });

    await enregistrer.executer({
      tenantId: "t1",
      id: menage.id,
      statut: "fait",
      notes: "",
      taches: menage.taches.map((t) => ({ ...t, fait: true })),
      qui: "menage@lcd.test",
    });

    const evalue = await evaluer.executer({
      tenantId: "t1",
      id: menage.id,
      score: 4,
      coutCentimes: 4500,
      dureeMinutes: 90,
    });
    expect(evalue.score).toBe(4);
    expect(evalue.coutCentimes).toBe(4500);
    expect(evalue.dureeMinutes).toBe(90);

    await expect(
      evaluer.executer({
        tenantId: "t1",
        id: menage.id,
        score: null,
        coutCentimes: null,
        dureeMinutes: null,
      }),
    ).rejects.toMatchObject({ code: "MENAGE_INVALIDE" });
  });
});
