import { describe, expect, it } from "vitest";
import type {
  CreerObjetTrouveData,
  MiseAJourObjetTrouveData,
  ObjetsTrouvesRepository,
} from "@/application/ports/objets-trouves-repository";
import {
  CloturerObjetTrouve,
  EnregistrerObjetTrouve,
  EnvoyerObjetTrouve,
  ReclamerObjetTrouve,
} from "@/application/use-cases/objet-trouve";
import {
  datePlusJours,
  dateIsoValide,
  eligibleAuDon,
  statutObjetValide,
  type ObjetTrouve,
} from "@/domain/objet-trouve";
import { LogementRepositoryMemoire } from "../helpers/logement-repository-memoire";

/**
 * Objets trouvés — refus et transitions (couverture 100 %, FR-030).
 */

class MemoireObjets implements ObjetsTrouvesRepository {
  items: ObjetTrouve[] = [];

  async creer(data: CreerObjetTrouveData): Promise<ObjetTrouve> {
    const maintenant = new Date();
    const objet: ObjetTrouve = {
      id: crypto.randomUUID(),
      ...data,
      statut: "trouve",
      fraisCentimes: 0,
      envoyeLe: null,
      createdAt: maintenant,
      updatedAt: maintenant,
    };
    this.items.push(objet);
    return objet;
  }
  async trouverParRef(tenantId: string, ref: string) {
    return this.items.find((o) => o.tenantId === tenantId && o.ref === ref) ?? null;
  }
  async trouverParId(tenantId: string, id: string) {
    return this.items.find((o) => o.tenantId === tenantId && o.id === id) ?? null;
  }
  async listerParLogement(tenantId: string, logementId: string) {
    return this.items.filter(
      (o) => o.tenantId === tenantId && o.logementId === logementId,
    );
  }
  async mettreAJour(
    tenantId: string,
    id: string,
    data: MiseAJourObjetTrouveData,
  ) {
    const objet = await this.trouverParId(tenantId, id);
    if (!objet) return null;
    Object.assign(objet, data, { updatedAt: new Date() });
    return objet;
  }
}

/**
 * Dépôt qui perd l'objet entre la lecture et l'écriture : `trouverParId`
 * répond la première fois, puis plus rien.
 */
function depotQuiPerd(objet: ObjetTrouve): ObjetsTrouvesRepository {
  let lectures = 0;
  return {
    async trouverParId() {
      lectures += 1;
      return lectures === 1 ? objet : null;
    },
    async mettreAJour() {
      return null;
    },
  } as unknown as ObjetsTrouvesRepository;
}

async function preparer() {
  const logements = new LogementRepositoryMemoire();
  const logement = await logements.creer({
    tenantId: "t1",
    code: "log1",
    nom: "Logement 1",
  });
  const objets = new MemoireObjets();
  return {
    logements,
    logement,
    objets,
    enregistrer: new EnregistrerObjetTrouve(objets, logements),
  };
}

const base = {
  tenantId: "t1",
  ref: "objet-1000",
  description: "Chargeur USB",
  lieu: "Salon",
  trouveLe: "2026-10-20",
};

describe("Objet trouvé — refus d'enregistrement", () => {
  it("refuse une référence invalide", async () => {
    const { logement, enregistrer } = await preparer();
    await expect(
      enregistrer.executer({ ...base, ref: "!!", logementId: logement.id }),
    ).rejects.toThrow("référence est invalide");
  });

  it("refuse un logement inconnu", async () => {
    const { enregistrer } = await preparer();
    await expect(
      enregistrer.executer({ ...base, logementId: "inconnu" }),
    ).rejects.toThrow("logement est introuvable");
  });

  it("refuse un objet invalide (description vide)", async () => {
    const { logement, enregistrer } = await preparer();
    await expect(
      enregistrer.executer({ ...base, description: "", logementId: logement.id }),
    ).rejects.toThrow();
  });
});


  it("refuse une description ou un lieu trop courts", async () => {
    const { logement, enregistrer } = await preparer();
    await expect(
      enregistrer.executer({ ...base, description: "x", logementId: logement.id }),
    ).rejects.toThrow("La description doit contenir");
    await expect(
      enregistrer.executer({ ...base, lieu: "x", logementId: logement.id }),
    ).rejects.toThrow("Le lieu doit contenir");
  });

  it("enregistre sans réservation associée", async () => {
    const { logement, enregistrer } = await preparer();
    const objet = await enregistrer.executer({ ...base, logementId: logement.id });
    expect(objet.reservationId).toBeNull();
  });


  it("renvoie l'objet existant pour une référence déjà enregistrée", async () => {
    const { logement, enregistrer } = await preparer();
    const premier = await enregistrer.executer({ ...base, logementId: logement.id });
    const second = await enregistrer.executer({ ...base, logementId: logement.id });
    expect(second.id).toBe(premier.id);
  });

  it("enregistre avec une réservation associée", async () => {
    const { logement, enregistrer } = await preparer();
    const objet = await enregistrer.executer({
      ...base,
      logementId: logement.id,
      reservationId: "resa-1",
    });
    expect(objet.reservationId).toBe("resa-1");
  });


  it("refuse une date de découverte invalide ou future", async () => {
    const { logement, enregistrer } = await preparer();
    await expect(
      enregistrer.executer({ ...base, trouveLe: "2026-02-30", logementId: logement.id }),
    ).rejects.toThrow("date de découverte est invalide");
    await expect(
      enregistrer.executer({ ...base, trouveLe: "2099-01-01", logementId: logement.id }),
    ).rejects.toThrow("ne peut pas être future");
  });

  it("refuse un nom de voyageur ou un contact trop longs", async () => {
    const { logement, enregistrer } = await preparer();
    await expect(
      enregistrer.executer({
        ...base,
        logementId: logement.id,
        voyageurNom: "x".repeat(121),
      }),
    ).rejects.toThrow("nom du voyageur");
    await expect(
      enregistrer.executer({
        ...base,
        logementId: logement.id,
        contact: "x".repeat(201),
      }),
    ).rejects.toThrow("Le contact doit contenir");
  });

  it("normalise un nom et un contact vides en null", async () => {
    const { logement, enregistrer } = await preparer();
    const objet = await enregistrer.executer({
      ...base,
      logementId: logement.id,
      voyageurNom: "   ",
      contact: "  ",
    });
    expect(objet.voyageurNom).toBeNull();
    expect(objet.contact).toBeNull();
  });


describe("Aides du domaine objet trouvé", () => {
  it("valide un statut connu et rejette un statut inconnu", () => {
    expect(statutObjetValide("trouve")).toBe(true);
    expect(statutObjetValide("inconnu")).toBe(false);
  });

  it("valide une date ISO et rejette un format ou un jour impossible", () => {
    expect(dateIsoValide("2027-01-01")).toBe(true);
    expect(dateIsoValide("2027-1-1")).toBe(false);
    expect(dateIsoValide("2027-02-30")).toBe(false);
  });

  it("décale une date de quelques jours", () => {
    expect(datePlusJours("2027-01-30", 3)).toBe("2027-02-02");
  });

  it("refuse le don d'un objet déjà envoyé", () => {
    expect(
      eligibleAuDon(
        { trouveLe: "2020-01-01", statut: "envoye" as never },
        new Date(),
      ),
    ).toBe(false);
  });
});

describe("Réclamation d'un objet", () => {
  async function objetPret() {
    const { logement, objets, enregistrer } = await preparer();
    const objet = await enregistrer.executer({ ...base, logementId: logement.id });
    return { objet, objets };
  }

  it("refuse un objet introuvable et un objet déjà traité", async () => {
    const { objets } = await objetPret();
    const reclamer = new ReclamerObjetTrouve(objets);
    await expect(
      reclamer.executer("t1", "inconnu", { voyageurNom: "Alice", contact: "0612" }),
    ).rejects.toThrow("Objet introuvable");

    const objet = objets.items[0]!;
    objet.statut = "donne";
    await expect(
      reclamer.executer("t1", objet.id, { voyageurNom: "Alice", contact: "0612" }),
    ).rejects.toThrow("déjà été traité");
  });

  it("refuse un nom trop court ou trop long", async () => {
    const { objets } = await objetPret();
    const reclamer = new ReclamerObjetTrouve(objets);
    const id = objets.items[0]!.id;
    await expect(
      reclamer.executer("t1", id, { voyageurNom: "A", contact: "0612" }),
    ).rejects.toThrow("Le nom doit contenir");
    await expect(
      reclamer.executer("t1", id, { voyageurNom: "x".repeat(200), contact: "0612" }),
    ).rejects.toThrow("Le nom doit contenir");
  });

  it("refuse un contact trop court", async () => {
    const { objets } = await objetPret();
    const reclamer = new ReclamerObjetTrouve(objets);
    await expect(
      reclamer.executer("t1", objets.items[0]!.id, { voyageurNom: "Alice", contact: "06" }),
    ).rejects.toThrow("Le contact doit contenir");
  });

  it("signale un objet perdu pendant la mise à jour", async () => {
    const { objet } = await objetPret();
    const reclamer = new ReclamerObjetTrouve(depotQuiPerd(objet));
    await expect(
      reclamer.executer("t1", objet.id, { voyageurNom: "Alice", contact: "0612" }),
    ).rejects.toThrow("Objet introuvable");
  });
});

describe("Envoi d'un objet", () => {
  async function objetPret() {
    const { logement, objets, enregistrer } = await preparer();
    const objet = await enregistrer.executer({ ...base, logementId: logement.id });
    return { objet, objets };
  }

  it("refuse un objet introuvable, déjà donné ou non réclamé", async () => {
    const { objets } = await objetPret();
    const envoyer = new EnvoyerObjetTrouve(objets);
    await expect(envoyer.executer("t1", "inconnu")).rejects.toThrow(
      "Objet introuvable",
    );

    const objet = objets.items[0]!;
    objet.statut = "donne";
    await expect(envoyer.executer("t1", objet.id)).rejects.toThrow(
      "déjà sorti du stock",
    );

    objet.statut = "trouve";
    await expect(envoyer.executer("t1", objet.id)).rejects.toThrow(
      "Réclamez l’objet",
    );
  });

  it("renvoie l'objet sans réécriture quand il est déjà envoyé", async () => {
    const { objets } = await objetPret();
    const objet = objets.items[0]!;
    objet.statut = "envoye";
    const envoye = await new EnvoyerObjetTrouve(objets).executer("t1", objet.id);
    expect(envoye.statut).toBe("envoye");
  });

  it("signale un objet perdu pendant la mise à jour", async () => {
    const { objet } = await objetPret();
    objet.statut = "reclame";
    const envoyer = new EnvoyerObjetTrouve(depotQuiPerd(objet));
    await expect(envoyer.executer("t1", objet.id)).rejects.toThrow(
      "Objet introuvable",
    );
  });
});

describe("Clôture d'un objet", () => {
  async function objetPret() {
    const { logement, objets, enregistrer } = await preparer();
    const objet = await enregistrer.executer({ ...base, logementId: logement.id });
    return { objet, objets };
  }

  it("refuse un objet introuvable et un objet déjà traité", async () => {
    const { objets } = await objetPret();
    const cloturer = new CloturerObjetTrouve(objets);
    await expect(cloturer.executer("t1", "inconnu")).rejects.toThrow(
      "Objet introuvable",
    );

    const objet = objets.items[0]!;
    objet.statut = "envoye";
    await expect(cloturer.executer("t1", objet.id)).rejects.toThrow(
      "déjà été traité",
    );
  });

  it("refuse le don avant le délai et l'accepte après", async () => {
    const { objets } = await objetPret();
    const objet = objets.items[0]!;
    const cloturer = new CloturerObjetTrouve(objets);
    const tot = new Date(`${objet.trouveLe}T00:00:00Z`);
    tot.setUTCDate(tot.getUTCDate() + 1);
    await expect(cloturer.executer("t1", objet.id, tot)).rejects.toThrow(
      "Attendez encore",
    );

    const tard = new Date(`${objet.trouveLe}T00:00:00Z`);
    tard.setUTCDate(tard.getUTCDate() + 400);
    const donne = await cloturer.executer("t1", objet.id, tard);
    expect(donne.statut).toBe("donne");
  });

  it("signale un objet perdu pendant la mise à jour", async () => {
    const { objet } = await objetPret();
    const tard = new Date(`${objet.trouveLe}T00:00:00Z`);
    tard.setUTCDate(tard.getUTCDate() + 400);
    const cloturer = new CloturerObjetTrouve(depotQuiPerd(objet));
    await expect(cloturer.executer("t1", objet.id, tard)).rejects.toThrow(
      "Objet introuvable",
    );
  });
});