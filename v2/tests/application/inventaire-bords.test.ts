import { describe, expect, it } from "vitest";
import {
  ChangerEtatBien,
  EnregistrerBien,
  LireTableauInventaire,
  UtiliserBien,
  aujourdHuiIso,
} from "@/application/use-cases/inventaire";
import type {
  BiensRepository,
  EvenementBien,
} from "@/application/ports/biens-repository";
import type { Bien, BienInput } from "@/domain/inventaire";

function bien(over: Partial<Bien> = {}): Bien {
  return {
    id: over.id ?? "b1",
    tenantId: "t1",
    logementId: "l1",
    qr: over.qr ?? "drap-1",
    categorie: over.categorie ?? "Linge",
    label: over.label ?? "Drap 160",
    dateAchat: over.dateAchat ?? "2026-01-01",
    prixAchatCentimes: over.prixAchatCentimes ?? 3000,
    fournisseur: null,
    garantieFin: over.garantieFin ?? null,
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
  evenements: string[] = [];

  async listerParLogement() {
    return this.items;
  }
  async trouverParQr(_t: string, _l: string, qr: string) {
    return this.items.find((b) => b.qr === qr) ?? null;
  }
  async enregistrer(input: BienInput) {
    const cree: Bien = {
      ...input,
      id: input.id ?? `b-${this.items.length + 1}`,
      lavagesNb: 0,
      utilisationsNb: 0,
      derniereUtilisation: null,
    };
    this.items.push(cree);
    return cree;
  }
  async enregistrerUtilisation(
    _t: string,
    id: string,
    laver: boolean,
    date: string,
  ) {
    const b = this.items.find((i) => i.id === id);
    if (!b) throw new Error("introuvable");
    b.utilisationsNb += 1;
    if (laver) b.lavagesNb += 1;
    b.derniereUtilisation = date;
    return b;
  }
  async changerEtat(
    _t: string,
    _id: string,
    _etat: Bien["etat"],
    _notes: string | null,
  ): Promise<Bien> {
    throw new Error("non utilisé");
  }
  async evenementExiste(_t: string, ref: string) {
    return this.evenements.includes(ref);
  }
  async enregistrerEvenement(e: EvenementBien) {
    if (!this.evenements.includes(e.ref)) this.evenements.push(e.ref);
  }
}

describe("inventaire — défauts et validation d'entrée", () => {
  it("calcule la date du jour par défaut et l'utilise dans le tableau", async () => {
    expect(aujourdHuiIso(new Date("2026-10-25T12:00:00Z"))).toBe("2026-10-25");
    const repo = new MemoireBiens();
    repo.items = [bien()];
    const tableau = await new LireTableauInventaire(repo).executer("t1", "l1");
    expect(tableau.biens).toHaveLength(1);
  });

  it("utilise un bien à la date du jour par défaut", async () => {
    const repo = new MemoireBiens();
    repo.items = [bien()];
    const apres = await new UtiliserBien(repo).executer({
      tenantId: "t1",
      logementId: "l1",
      qr: "drap-1",
      laver: false,
      qui: "[EMAIL_5]",
      ref: "use-defaut",
    });
    expect(apres.derniereUtilisation).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(repo.evenements).toEqual(["use-defaut:drap-1"]);
  });

  it("refuse des dates d'achat et de garantie invalides", async () => {
    const cas = new EnregistrerBien(new MemoireBiens());
    await expect(
      cas.executer({
        tenantId: "t1",
        logementId: "l1",
        qr: "drap-1",
        categorie: "Linge",
        label: "Drap",
        dateAchat: "2026-13-40",
        prixAchatCentimes: 3000,
        fournisseur: null,
        garantieFin: null,
        etat: 4,
        photoUrl: null,
        notes: null,
      }),
    ).rejects.toMatchObject({ code: "INVENTAIRE_INVALIDE" });

    await expect(
      cas.executer({
        tenantId: "t1",
        logementId: "l1",
        qr: "drap-1",
        categorie: "Linge",
        label: "Drap",
        dateAchat: null,
        prixAchatCentimes: 3000,
        fournisseur: null,
        garantieFin: "pas-une-date",
        etat: 4,
        photoUrl: null,
        notes: null,
      }),
    ).rejects.toMatchObject({ code: "INVENTAIRE_INVALIDE" });
  });

  it("refuse un fournisseur trop long", async () => {
    await expect(
      new EnregistrerBien(new MemoireBiens()).executer({
        tenantId: "t1",
        logementId: "l1",
        qr: "drap-1",
        categorie: "Linge",
        label: "Drap",
        dateAchat: null,
        prixAchatCentimes: 3000,
        fournisseur: "x".repeat(121),
        garantieFin: null,
        etat: 4,
        photoUrl: null,
        notes: null,
      }),
    ).rejects.toMatchObject({ code: "INVENTAIRE_INVALIDE" });
  });

  it("refuse une utilisation d'un bien introuvable", async () => {
    await expect(
      new UtiliserBien(new MemoireBiens()).executer({
        tenantId: "t1",
        logementId: "l1",
        qr: "absent",
        laver: false,
        qui: "[EMAIL_5]",
        ref: "use-1",
        aujourdHui: "2026-10-25",
      }),
    ).rejects.toMatchObject({ code: "INVENTAIRE_INVALIDE" });
  });

  it("refuse de changer l'état d'un bien introuvable", async () => {
    await expect(
      new ChangerEtatBien(new MemoireBiens()).executer({
        tenantId: "t1",
        logementId: "l1",
        qr: "absent",
        etat: 4,
        note: null,
        qui: "[EMAIL_5]",
        ref: "etat-1",
      }),
    ).rejects.toMatchObject({ code: "INVENTAIRE_INVALIDE" });
  });

  it("refuse un état hors bornes", async () => {
    const repo = new MemoireBiens();
    repo.items = [bien()];
    await expect(
      new ChangerEtatBien(repo).executer({
        tenantId: "t1",
        logementId: "l1",
        qr: "drap-1",
        etat: 9,
        note: null,
        qui: "[EMAIL_5]",
        ref: "etat-1",
      }),
    ).rejects.toMatchObject({ code: "INVENTAIRE_INVALIDE" });
  });
});
