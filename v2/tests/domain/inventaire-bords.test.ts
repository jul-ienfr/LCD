import { describe, expect, it } from "vitest";
import {
  alertesInventaire,
  garantieJoursRestants,
  inactiviteJours,
  statsInventaire,
  validerBien,
  type Bien,
} from "@/domain/inventaire";
import { ErreurMetier } from "@/domain/erreurs";

/**
 * Inventaire — calculs et validation (couverture 100 %, FR-030).
 */

function bien(over: Partial<Bien> = {}): Bien {
  return {
    id: "b1",
    tenantId: "t1",
    logementId: "l1",
    qr: "drap-1",
    categorie: "Linge",
    label: "Drap 160",
    dateAchat: "2026-01-01",
    prixAchatCentimes: 3000,
    fournisseur: null,
    garantieFin: null,
    lavagesNb: 0,
    utilisationsNb: 0,
    derniereUtilisation: null,
    etat: 5,
    photoUrl: null,
    notes: null,
    ...over,
  };
}

describe("inactiviteJours et garantieJoursRestants", () => {
  it("retourne null sur une date illisible", () => {
    expect(inactiviteJours(bien({ dateAchat: "pas-date" }), "2026-10-01")).toBeNull();
    expect(garantieJoursRestants(bien({ garantieFin: "pas-date" }), "2026-10-01")).toBeNull();
  });

  it("retourne null sans référence d'activité ni garantie", () => {
    expect(
      inactiviteJours({ derniereUtilisation: null, dateAchat: null }, "2026-10-01"),
    ).toBeNull();
    expect(garantieJoursRestants({ garantieFin: null }, "2026-10-01")).toBeNull();
  });

  it("compte les jours depuis la dernière utilisation", () => {
    expect(
      inactiviteJours(
        { derniereUtilisation: "2026-09-01", dateAchat: "2026-01-01" },
        "2026-10-01",
      ),
    ).toBe(30);
  });
});

describe("alertesInventaire", () => {
  it("signale dormant, remplacement et garantie proche, ignore le reste", () => {
    const alertes = alertesInventaire(
      [
        bien({ id: "dormant", dateAchat: "2025-01-01", etat: 5 }),
        bien({ id: "remplace", etat: 1 }),
        bien({ id: "garantie", garantieFin: "2026-10-10" }),
        bien({ id: "expiree", garantieFin: "2026-01-10" }),
      ],
      "2026-10-01",
    );
    expect(alertes.dormants.map((d) => d.bien.id)).toContain("dormant");
    expect(alertes.remplacements.map((b) => b.id)).toContain("remplace");
    expect(alertes.garanties.map((g) => g.bien.id)).toEqual(["garantie"]);
  });
});

describe("statsInventaire", () => {
  it("calcule coûts, âges et budget avec des valeurs manquantes", () => {
    const stats = statsInventaire(
      [
        bien({ id: "a", prixAchatCentimes: null, dateAchat: null, utilisationsNb: 2 }),
        bien({ id: "b", prixAchatCentimes: 0 }),
        bien({ id: "e", prixAchatCentimes: null, dateAchat: "pas-date" }),
        bien({ id: "c", prixAchatCentimes: 10_000, utilisationsNb: 0 }),
        bien({ id: "d", prixAchatCentimes: 9000, utilisationsNb: 9, etat: 2 }),
      ],
      "2026-10-01",
    );
    expect(stats.rotations).toBe(11);
    expect(stats.coutParSejour).toHaveLength(2);
    expect(stats.budgetPrevisionnelCentimes).toBe(9000);
  });

  it("renvoie un âge moyen nul sans date valide", () => {
    const stats = statsInventaire([bien({ dateAchat: null })], "2026-10-01");
    expect(stats.ageMoyenJours).toBeNull();
  });

  it("trie l'usure à état égal par utilisation puis lavage", () => {
    const stats = statsInventaire(
      [
        bien({ id: "bas", etat: 4, utilisationsNb: 1, lavagesNb: 1 }),
        bien({ id: "haut", etat: 4, utilisationsNb: 5, lavagesNb: 5 }),
      ],
      "2026-10-01",
    );
    expect(stats.topUsure.map((b) => b.id)).toEqual(["haut", "bas"]);
  });

  it("ne compte pas de budget pour un bien à remplacer sans prix", () => {
    const stats = statsInventaire(
      [bien({ id: "sans-prix", etat: 1, prixAchatCentimes: null })],
      "2026-10-01",
    );
    expect(stats.budgetPrevisionnelCentimes).toBe(0);
  });
});

describe("validerBien — refus", () => {
  const base = {
    qr: "drap-1",
    categorie: "Linge",
    label: "Drap",
    prixAchatCentimes: null,
    etat: 3,
  };

  it("refuse une catégorie vide ou trop longue", () => {
    expect(() => validerBien({ ...base, categorie: " " })).toThrow(ErreurMetier);
    expect(() =>
      validerBien({ ...base, categorie: "x".repeat(61) }),
    ).toThrow(ErreurMetier);
  });

  it("refuse un libellé vide ou trop long", () => {
    expect(() => validerBien({ ...base, label: " " })).toThrow(ErreurMetier);
    expect(() =>
      validerBien({ ...base, label: "x".repeat(121) }),
    ).toThrow(ErreurMetier);
  });

  it("refuse un prix hors bornes", () => {
    for (const prix of [-1, 1.5, 10_000_001]) {
      expect(() =>
        validerBien({ ...base, prixAchatCentimes: prix }),
      ).toThrow(ErreurMetier);
    }
  });

  it("accepte la forme valide", () => {
    expect(() => validerBien(base)).not.toThrow();
  });
});
