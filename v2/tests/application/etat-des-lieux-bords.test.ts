import { describe, expect, it } from "vitest";
import type { BiensRepository } from "@/application/ports/biens-repository";
import type {
  CreerEtatDesLieuxData,
  EtatsDesLieuxRepository,
  MettreAJourEtatDesLieuxData,
} from "@/application/ports/etats-des-lieux-repository";
import {
  CompleterEtatDesLieux,
  CreerBrouillonEtatDesLieux,
  EnregistrerEtatDesLieux,
} from "@/application/use-cases/etat-des-lieux";
import type { EtatDesLieux } from "@/domain/etat-des-lieux";
import type { Bien, BienInput } from "@/domain/inventaire";
import { ReservationRepositoryMemoire } from "../helpers/reservation-repository-memoire";

function bien(over: Partial<Bien> = {}): Bien {
  return {
    id: over.id ?? "b1",
    tenantId: "t1",
    logementId: over.logementId ?? "l1",
    qr: over.qr ?? "drap-1",
    categorie: "Linge",
    label: over.label ?? "Drap 160",
    dateAchat: null,
    prixAchatCentimes: 4000,
    fournisseur: null,
    garantieFin: null,
    lavagesNb: 0,
    utilisationsNb: 0,
    derniereUtilisation: null,
    etat: over.etat ?? 5,
    photoUrl: null,
    notes: null,
  };
}

class MemoireBiens implements BiensRepository {
  items: Bien[] = [];

  async listerParLogement(_t: string, logementId: string) {
    return this.items.filter((b) => b.logementId === logementId);
  }
  async trouverParQr(_t: string, _l: string, qr: string) {
    return this.items.find((b) => b.qr === qr) ?? null;
  }
  async enregistrer(input: BienInput) {
    const cree = bien({ ...input, id: input.id ?? crypto.randomUUID() });
    this.items.push(cree);
    return cree;
  }
  async enregistrerUtilisation(): Promise<Bien> {
    throw new Error("non utilisé");
  }
  async changerEtat(): Promise<Bien> {
    throw new Error("non utilisé");
  }
  async evenementExiste(): Promise<boolean> {
    return false;
  }
  async enregistrerEvenement(): Promise<void> {}
}

class MemoireEtats implements EtatsDesLieuxRepository {
  items: EtatDesLieux[] = [];

  async creer(data: CreerEtatDesLieuxData): Promise<EtatDesLieux> {
    const maintenant = new Date();
    const etat: EtatDesLieux = {
      id: crypto.randomUUID(),
      ...data,
      createdAt: maintenant,
      updatedAt: maintenant,
    };
    this.items.push(etat);
    return etat;
  }
  async mettreAJour(
    tenantId: string,
    id: string,
    data: MettreAJourEtatDesLieuxData,
  ) {
    const etat = this.items.find((e) => e.tenantId === tenantId && e.id === id);
    if (!etat) return null;
    etat.notes = data.notes;
    etat.lignes = etat.lignes.map((ligne) => {
      const constat = data.lignes.find((entree) => entree.qr === ligne.qr);
      return constat ? { ...ligne, ...constat } : ligne;
    });
    etat.updatedAt = new Date();
    return etat;
  }
  async trouverParRef(tenantId: string, ref: string) {
    return (
      this.items.find((e) => e.tenantId === tenantId && e.ref === ref) ?? null
    );
  }
  async trouverParId(tenantId: string, id: string) {
    return (
      this.items.find((e) => e.tenantId === tenantId && e.id === id) ?? null
    );
  }
  async listerParTenant(tenantId: string) {
    return this.items.filter((e) => e.tenantId === tenantId);
  }
}

function preparer() {
  const biens = new MemoireBiens();
  biens.items = [bien({ id: "b1", qr: "drap-1", label: "Drap 160", etat: 5 })];
  const etats = new MemoireEtats();
  const reservations = new ReservationRepositoryMemoire();
  return { biens, etats, reservations };
}

const base = {
  tenantId: "t1",
  logementId: "l1",
  reservationId: null,
  type: "sortie",
  date: "2026-10-25",
};

describe("état des lieux — entrées invalides et introuvables", () => {
  it("refuse une référence invalide (enregistrement et brouillon)", async () => {
    const { biens, etats, reservations } = preparer();
    await expect(
      new EnregistrerEtatDesLieux(etats, biens, reservations).executer({
        ...base,
        ref: "x",
        constats: {},
      }),
    ).rejects.toMatchObject({ code: "ETAT_DES_LIEUX_INVALIDE" });
    await expect(
      new CreerBrouillonEtatDesLieux(etats, biens, reservations).executer({
        tenantId: "t1",
        logementId: "l1",
        reservationId: "resa-1",
        ref: "x",
        date: "2026-10-25",
      }),
    ).rejects.toMatchObject({ code: "ETAT_DES_LIEUX_INVALIDE" });
  });

  it("retourne le brouillon existant sans le recréer", async () => {
    const { biens, etats, reservations } = preparer();
    const reservation = await reservations.creer({
      tenantId: "t1",
      logementId: "l1",
      ref: "resa-doublon",
      voyageurs: 2,
      debut: "2026-10-01",
      fin: "2026-10-05",
      montantCentimes: 40_000,
    });
    const cas = new CreerBrouillonEtatDesLieux(etats, biens, reservations);
    const premier = await cas.executer({
      tenantId: "t1",
      logementId: "l1",
      reservationId: reservation.id,
      ref: "edl-doublon",
      date: "2026-10-05",
    });
    const second = await cas.executer({
      tenantId: "t1",
      logementId: "l1",
      reservationId: reservation.id,
      ref: "edl-doublon",
      date: "2026-10-06",
    });
    expect(second.id).toBe(premier.id);
    expect(etats.items).toHaveLength(1);
  });

  it("refuse un séjour inconnu pour le brouillon", async () => {
    const { biens, etats, reservations } = preparer();
    await expect(
      new CreerBrouillonEtatDesLieux(etats, biens, reservations).executer({
        tenantId: "t1",
        logementId: "l1",
        reservationId: "inconnue",
        ref: "edl-inconnu",
        date: "2026-10-05",
      }),
    ).rejects.toMatchObject({ code: "ETAT_DES_LIEUX_INVALIDE" });
  });

  it("refuse un brouillon sans bien inventorié", async () => {
    const { biens, etats, reservations } = preparer();
    const reservation = await reservations.creer({
      tenantId: "t1",
      logementId: "l2",
      ref: "resa-vide",
      voyageurs: 2,
      debut: "2026-10-01",
      fin: "2026-10-05",
      montantCentimes: 40_000,
    });
    await expect(
      new CreerBrouillonEtatDesLieux(etats, biens, reservations).executer({
        tenantId: "t1",
        logementId: "l2",
        reservationId: reservation.id,
        ref: "edl-vide",
        date: "2026-10-05",
      }),
    ).rejects.toMatchObject({ code: "ETAT_DES_LIEUX_INVALIDE" });
  });

  it("retourne null quand l'état à compléter n'existe pas", async () => {
    const { etats } = preparer();
    expect(
      await new CompleterEtatDesLieux(etats).executer({
        tenantId: "t1",
        id: "absent",
        constats: {},
      }),
    ).toBeNull();
  });

  it("crée un état sans séjour rattaché", async () => {
    const { biens, etats, reservations } = preparer();
    const etat = await new EnregistrerEtatDesLieux(
      etats,
      biens,
      reservations,
    ).executer({ ...base, ref: "edl-sans-resa", constats: {} });
    expect(etat.reservationId).toBeNull();
    expect(etat.lignes).toHaveLength(1);
  });

  it("accepte un séjour rattaché au bon logement", async () => {
    const { biens, etats, reservations } = preparer();
    const reservation = await reservations.creer({
      tenantId: "t1",
      logementId: "l1",
      ref: "resa-ok",
      voyageurs: 2,
      debut: "2026-10-01",
      fin: "2026-10-05",
      montantCentimes: 40_000,
    });
    const etat = await new EnregistrerEtatDesLieux(
      etats,
      biens,
      reservations,
    ).executer({
      ...base,
      reservationId: reservation.id,
      ref: "edl-avec-resa",
      constats: {},
    });
    expect(etat.reservationId).toBe(reservation.id);
  });
});
