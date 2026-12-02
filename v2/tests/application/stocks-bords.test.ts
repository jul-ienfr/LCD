import { describe, expect, it } from "vitest";
import {
  CalculerCourses,
  ConsommerRotation,
  EnregistrerConsommable,
  ListerConsommables,
  ReassortirConsommables,
} from "@/application/use-cases/stocks";
import type { ConsommablesRepository } from "@/application/ports/consommables-repository";
import type {
  Consommable,
  ConsommableInput,
  MouvementStock,
} from "@/domain/stocks";

/**
 * Stocks — refus et ciblage (couverture 100 %, FR-030).
 */

function conso(over: Partial<Consommable> = {}): Consommable {
  return {
    id: over.id ?? "id-1",
    tenantId: "t1",
    logementId: "l1",
    code: over.code ?? "papier-wc",
    label: over.label ?? "Papier WC",
    stock: over.stock ?? 2,
    unite: "rouleau",
    seuil: over.seuil ?? 3,
    cible: over.cible ?? 8,
    consoRotation: over.consoRotation ?? 2,
  };
}

class MemoireConsommables implements ConsommablesRepository {
  items: Consommable[] = [];
  mouvements: string[] = [];

  async listerParLogement(_tenantId: string, logementId: string) {
    return this.items.filter((i) => i.logementId === logementId);
  }
  async trouverParCode(_tenantId: string, logementId: string, code: string) {
    return (
      this.items.find((i) => i.logementId === logementId && i.code === code) ?? null
    );
  }
  async enregistrer(input: ConsommableInput) {
    const existant = this.items.find(
      (i) => i.logementId === input.logementId && i.code === input.code,
    );
    if (existant) {
      Object.assign(existant, input, { id: existant.id });
      return existant;
    }
    const cree: Consommable = { ...input, id: input.id ?? `id-${this.items.length + 1}` };
    this.items.push(cree);
    return cree;
  }
  async mettreAJourStock(_tenantId: string, id: string, stock: number) {
    const item = this.items.find((i) => i.id === id);
    if (!item) throw new Error("introuvable");
    item.stock = stock;
    return item;
  }
  async mouvementExiste(_tenantId: string, ref: string) {
    return this.mouvements.includes(ref);
  }
  async enregistrerMouvement(m: Omit<MouvementStock, "id">) {
    if (!this.mouvements.includes(m.ref)) this.mouvements.push(m.ref);
  }
}

const base = {
  tenantId: "t1",
  logementId: "l1",
  code: "papier-wc",
  label: "Papier WC",
  stock: 2,
  unite: "rouleau",
  seuil: 3,
  cible: 8,
  consoRotation: 2,
};

describe("EnregistrerConsommable — refus", () => {
  it("refuse un libellé vide ou trop long", async () => {
    const cas = new EnregistrerConsommable(new MemoireConsommables());
    await expect(cas.executer({ ...base, label: "" })).rejects.toThrow(
      "libellé doit contenir",
    );
    await expect(cas.executer({ ...base, label: "x".repeat(121) })).rejects.toThrow(
      "libellé doit contenir",
    );
  });

  it("refuse une unité trop longue", async () => {
    const cas = new EnregistrerConsommable(new MemoireConsommables());
    await expect(cas.executer({ ...base, unite: "x".repeat(21) })).rejects.toThrow(
      "unité est limitée",
    );
  });

  it("applique « unité » quand l'unité est vide", async () => {
    const cas = new EnregistrerConsommable(new MemoireConsommables());
    const cree = await cas.executer({ ...base, unite: "  " });
    expect(cree.unite).toBe("unité");
  });

  it("refuse un stock négatif", async () => {
    const cas = new EnregistrerConsommable(new MemoireConsommables());
    await expect(cas.executer({ ...base, stock: -1 })).rejects.toThrow();
  });
});

describe("Rotation et réassort — ciblage", () => {
  it("refuse un consommable introuvable quand un code est ciblé", async () => {
    const repo = new MemoireConsommables();
    await expect(
      new ConsommerRotation(repo).executer({
        tenantId: "t1",
        logementId: "l1",
        code: "inconnu",
        qui: "alice",
        ref: "rot-1",
      }),
    ).rejects.toThrow("Consommable introuvable");
    await expect(
      new ReassortirConsommables(repo).executer({
        tenantId: "t1",
        logementId: "l1",
        code: "inconnu",
        qui: "alice",
        ref: "reassort-1",
      }),
    ).rejects.toThrow("Consommable introuvable");
  });

  it("cible un seul consommable par son code", async () => {
    const repo = new MemoireConsommables();
    repo.items = [conso({ stock: 3 }), conso({ id: "id-2", code: "savon", stock: 3 })];
    await new ConsommerRotation(repo).executer({
      tenantId: "t1",
      logementId: "l1",
      code: "papier-wc",
      qui: "alice",
      ref: "rot-2",
    });
    expect(repo.items[0]?.stock).toBe(1);
    expect(repo.items[1]?.stock).toBe(3);
  });

  it("ignore un consommable sans consommation et utilise « inconnu » si qui est vide", async () => {
    const repo = new MemoireConsommables();
    repo.items = [conso({ consoRotation: 0 })];
    const resultat = await new ConsommerRotation(repo).executer({
      tenantId: "t1",
      logementId: "l1",
      qui: "   ",
      ref: "rot-3",
    });
    expect(resultat[0]?.stock).toBe(2);
    expect(repo.mouvements).toEqual([]);
  });

  it("n'écrit aucun mouvement quand le stock est déjà à zéro", async () => {
    const repo = new MemoireConsommables();
    repo.items = [conso({ stock: 0 })];
    await new ConsommerRotation(repo).executer({
      tenantId: "t1",
      logementId: "l1",
      qui: "alice",
      ref: "rot-4",
    });
    expect(repo.mouvements).toEqual([]);
  });

  it("ne réassortit pas un stock déjà à la cible", async () => {
    const repo = new MemoireConsommables();
    repo.items = [conso({ stock: 8 })];
    await new ReassortirConsommables(repo).executer({
      tenantId: "t1",
      logementId: "l1",
      qui: "alice",
      ref: "reassort-2",
    });
    expect(repo.items[0]?.stock).toBe(8);
    expect(repo.mouvements).toEqual([]);
  });

  it("réassortit un consommable ciblé par code", async () => {
    const repo = new MemoireConsommables();
    repo.items = [conso({ stock: 1 })];
    await new ReassortirConsommables(repo).executer({
      tenantId: "t1",
      logementId: "l1",
      code: "papier-wc",
      qui: "alice",
      ref: "reassort-3",
    });
    expect(repo.items[0]?.stock).toBe(8);
  });
});

describe("Lister et calculer les courses", () => {
  it("liste les consommables d'un logement", async () => {
    const repo = new MemoireConsommables();
    repo.items = [conso()];
    const items = await new ListerConsommables(repo).executer("t1", "l1");
    expect(items).toHaveLength(1);
  });

  it("calcule les courses d'un logement", async () => {
    const repo = new MemoireConsommables();
    repo.items = [conso({ stock: 0 })];
    const courses = await new CalculerCourses(repo).executer("t1", "l1");
    expect(courses.ruptures).toHaveLength(1);
  });

  it("ignore un réassort déjà effectué pour la même référence", async () => {
    const repo = new MemoireConsommables();
    repo.items = [conso({ stock: 1 })];
    repo.mouvements = ["reassort-4:papier-wc"];
    await new ReassortirConsommables(repo).executer({
      tenantId: "t1",
      logementId: "l1",
      qui: "alice",
      ref: "reassort-4",
    });
    expect(repo.items[0]?.stock).toBe(1);
  });

  it("réassortit plusieurs consommables et utilise « inconnu » si qui est vide", async () => {
    const repo = new MemoireConsommables();
    repo.items = [conso({ stock: 1 }), conso({ id: "id-2", code: "savon", stock: 0 })];
    await new ReassortirConsommables(repo).executer({
      tenantId: "t1",
      logementId: "l1",
      qui: "  ",
      ref: "reassort-5",
    });
    expect(repo.items.map((i) => i.stock)).toEqual([8, 8]);
    expect(repo.mouvements).toEqual(["reassort-5:papier-wc", "reassort-5:savon"]);
  });
});