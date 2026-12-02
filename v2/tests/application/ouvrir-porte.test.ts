import { beforeEach, describe, expect, it, vi } from "vitest";
import { creerOuvrirPorte } from "@/application/services/ouvrir-porte";
import type { PortesRepository } from "@/application/ports/portes-repository";
import type { RuntimeBox } from "@/application/ports/runtime-box";
import type { PorteResolue } from "@/domain/portes/porte";
import { ErreurMetier } from "@/domain/erreurs";
import { JournalOuvertureMemoire } from "@/lib/server/journal-ouverture";

const TENANT = "t1";
const LOGEMENT = "l1";
const PORTE = "p1";

function resolution(actif = true): PorteResolue {
  return {
    porte: {
      id: PORTE,
      tenantId: TENANT,
      siteId: "s1",
      intercomId: "i1",
      code: "hall",
      type: "gache_immeuble",
      scriptCible: "unlock_front",
      guardProfile: "standard",
      actif,
    },
    site: {
      id: "s1",
      tenantId: TENANT,
      code: "site_santa_severa",
      nom: "Santa Severa",
      boxId: "box-sud",
      baseUrl: "https://ha.example.test",
      runtime: "ha",
      actif: true,
    },
    deviceApiId: 12345,
  };
}

function depot(resolue: PorteResolue | null): PortesRepository {
  return {
    resoudre: vi.fn(async () => resolue),
    codeLogement: vi.fn(async () => "log1"),
  } as unknown as PortesRepository;
}

function box(comportement?: () => Promise<void>): RuntimeBox {
  return {
    etat: vi.fn(async () => ({
      boxId: "box-sud",
      enLigne: true,
      derniereVue: new Date(),
    })),
    executer: vi.fn(comportement ?? (async () => undefined)),
  };
}

function demande(overrides: Partial<{ confirme: boolean; porteId: string }> = {}) {
  return {
    tenantId: TENANT,
    logementId: LOGEMENT,
    porteId: overrides.porteId ?? PORTE,
    confirme: overrides.confirme ?? true,
    source: "manuel" as const,
    acteur: "hote@example.test",
  };
}

describe("ouvrirPorte — le seul chemin d'ouverture", () => {
  let journal: JournalOuvertureMemoire;

  beforeEach(() => {
    journal = new JournalOuvertureMemoire();
  });

  it("ouvre une porte autorisée et écrit une ligne d'audit", async () => {
    const b = box();
    const ouvrir = creerOuvrirPorte({ portes: depot(resolution()), box: b, journal });

    const resultat = await ouvrir(demande());

    expect(resultat.outcome).toBe("performed");
    expect(resultat.reason).toBe("");
    expect(resultat.porteCode).toBe("hall");
    expect(resultat.logementCode).toBe("log1");
    expect(b.executer).toHaveBeenCalledTimes(1);
    // Objet logique transmis : log1_ouvrir_hall, jamais un entity_id.
    expect(b.executer).toHaveBeenCalledWith(
      "box-sud",
      "unlock_front",
      expect.objectContaining({ objet: "log1_ouvrir_hall", porte: "hall" }),
    );
    // Contrat de `lcd.ouvrir_porte` : il exige `confirme` et `script_cible`,
    // et refuse un appel sans confirmation. Sans ces deux champs, toute
    // ouverture serait refusée côté HA.
    expect(b.executer).toHaveBeenCalledWith(
      "box-sud",
      "unlock_front",
      expect.objectContaining({
        confirme: true,
        script_cible: "unlock_front",
        logement_id: "log1",
      }),
    );
    expect(journal.entrees).toHaveLength(1);
    expect(journal.entrees[0]!).toMatchObject({
      outcome: "performed",
      reason: "",
      porteCode: "hall",
      logementCode: "log1",
    });
  });

  it("refuse sans appeler la box quand le couple n'est pas autorisé", async () => {
    const b = box();
    const ouvrir = creerOuvrirPorte({ portes: depot(null), box: b, journal });

    const resultat = await ouvrir(demande());

    expect(resultat.outcome).toBe("refused");
    expect(resultat.reason).toBe("non_autorise");
    expect(b.executer).not.toHaveBeenCalled();
    expect(journal.entrees).toHaveLength(1);
    expect(journal.entrees[0]!.reason).toBe("non_autorise");
  });

  it("refuse une demande non confirmée avant tout appel réseau", async () => {
    const b = box();
    const ouvrir = creerOuvrirPorte({ portes: depot(resolution()), box: b, journal });

    const resultat = await ouvrir(demande({ confirme: false }));

    expect(resultat.reason).toBe("confirmation_requise");
    expect(b.executer).not.toHaveBeenCalled();
    expect(journal.entrees[0]!.outcome).toBe("refused");
  });

  it("refuse une porte inactive", async () => {
    const b = box();
    const ouvrir = creerOuvrirPorte({ portes: depot(resolution(false)), box: b, journal });

    const resultat = await ouvrir(demande());

    expect(resultat.reason).toBe("porte_inactive");
    expect(b.executer).not.toHaveBeenCalled();
  });

  it("remonte un refus de garde HA en cooldown_active", async () => {
    const b = box(async () => {
      throw new ErreurMetier("NON_AUTORISE", "cooldown_active");
    });
    const ouvrir = creerOuvrirPorte({ portes: depot(resolution()), box: b, journal });

    const resultat = await ouvrir(demande());

    expect(resultat.outcome).toBe("refused");
    expect(resultat.reason).toBe("cooldown_active");
    expect(journal.entrees).toHaveLength(1);
  });

  it("n'essaie jamais deux fois après un échec réseau (FR-011)", async () => {
    const b = box(async () => {
      throw new Error("ECONNREFUSED");
    });
    const ouvrir = creerOuvrirPorte({ portes: depot(resolution()), box: b, journal });

    const resultat = await ouvrir(demande());

    expect(resultat.outcome).toBe("failed");
    expect(b.executer).toHaveBeenCalledTimes(1);
    expect(journal.entrees).toHaveLength(1);
    expect(journal.entrees[0]!.outcome).toBe("failed");
  });

  it("écrit exactement une ligne d'audit par demande, sur 20 cas couvrant les 6 motifs (SC-003)", async () => {
    // Un cas par branche de la séquence, y compris les deux issues d'appel.
    const cas: Array<{
      demande: ReturnType<typeof demande>;
      depot: PortesRepository;
      box: RuntimeBox;
      motifAttendu: string;
    }> = [
      // performed
      ...Array.from({ length: 3 }, () => ({
        demande: demande(),
        depot: depot(resolution()),
        box: box(),
        motifAttendu: "",
      })),
      // confirmation_requise
      ...Array.from({ length: 3 }, () => ({
        demande: demande({ confirme: false }),
        depot: depot(resolution()),
        box: box(),
        motifAttendu: "confirmation_requise",
      })),
      // non_autorise (résolution nulle)
      ...Array.from({ length: 3 }, () => ({
        demande: demande(),
        depot: depot(null),
        box: box(),
        motifAttendu: "non_autorise",
      })),
      // porte_inactive
      ...Array.from({ length: 3 }, () => ({
        demande: demande(),
        depot: depot(resolution(false)),
        box: box(),
        motifAttendu: "porte_inactive",
      })),
      // cooldown_active (refus HA)
      ...Array.from({ length: 4 }, () => ({
        demande: demande(),
        depot: depot(resolution()),
        box: box(async () => {
          throw new ErreurMetier("NON_AUTORISE", "cooldown_active");
        }),
        motifAttendu: "cooldown_active",
      })),
      // box_injoignable (panne réseau → échec)
      ...Array.from({ length: 4 }, () => ({
        demande: demande(),
        depot: depot(resolution()),
        box: box(async () => {
          throw new Error("ETIMEDOUT");
        }),
        motifAttendu: "box_injoignable",
      })),
    ];

    expect(cas).toHaveLength(20);
    const motifsVus = new Set<string>();

    for (const c of cas) {
      const avant = journal.entrees.length;
      const ouvrir = creerOuvrirPorte({
        portes: c.depot,
        box: c.box,
        journal,
      });
      const resultat = await ouvrir(c.demande);
      expect(resultat.reason).toBe(c.motifAttendu);
      // Exactement une ligne par demande, jamais deux.
      expect(journal.entrees.length).toBe(avant + 1);
      motifsVus.add(c.motifAttendu === "" ? "performed" : c.motifAttendu);
    }

    expect(journal.entrees).toHaveLength(20);
    expect([...motifsVus].sort()).toEqual([
      "box_injoignable",
      "confirmation_requise",
      "cooldown_active",
      "non_autorise",
      "performed",
      "porte_inactive",
    ]);
  });
});
