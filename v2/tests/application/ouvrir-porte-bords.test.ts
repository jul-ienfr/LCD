import { describe, expect, it, vi } from "vitest";
import { creerOuvrirPorte } from "@/application/services/ouvrir-porte";
import type { PortesRepository } from "@/application/ports/portes-repository";
import type { RuntimeBox } from "@/application/ports/runtime-box";
import type { PorteResolue } from "@/domain/portes/porte";
import { ErreurMetier } from "@/domain/erreurs";
import { JournalOuvertureMemoire } from "@/lib/server/journal-ouverture";

/**
 * Ouvrir une porte — cas limites (couverture 100 %, FR-030) : code logement
 * absent (objet logique nul) et refus HA sans motif connu.
 */

const TENANT = "t1";
const LOGEMENT = "l1";
const PORTE = "p1";

function resolution(): PorteResolue {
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
      actif: true,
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

function depot(
  resolue: PorteResolue | null,
  codeLogement: string | null = "log1",
): PortesRepository {
  return {
    resoudre: vi.fn(async () => resolue),
    codeLogement: vi.fn(async () => codeLogement),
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

function demande() {
  return {
    tenantId: TENANT,
    logementId: LOGEMENT,
    porteId: PORTE,
    confirme: true,
    source: "manuel" as const,
    acteur: "hote@example.test",
  };
}

describe("ouvrirPorte — cas limites", () => {
  it("appelle la box avec un objet nul quand le code logement est indisponible", async () => {
    const journal = new JournalOuvertureMemoire();
    const b = box();
    const ouvrir = creerOuvrirPorte({
      portes: depot(resolution(), null),
      box: b,
      journal,
    });

    const resultat = await ouvrir(demande());

    expect(resultat.outcome).toBe("performed");
    expect(resultat.logementCode).toBeNull();
    expect(b.executer).toHaveBeenCalledWith(
      "box-sud",
      "unlock_front",
      expect.objectContaining({ objet: null, logement: null, logement_id: null }),
    );
    expect(journal.entrees).toHaveLength(1);
  });

  it("traduit un refus HA sans motif connu en garde_refusee", async () => {
    const journal = new JournalOuvertureMemoire();
    const b = box(async () => {
      throw new ErreurMetier("NON_AUTORISE", "ok");
    });
    const ouvrir = creerOuvrirPorte({
      portes: depot(resolution()),
      box: b,
      journal,
    });

    const resultat = await ouvrir(demande());

    expect(resultat.outcome).toBe("refused");
    expect(resultat.reason).toBe("garde_refusee");
    expect(journal.entrees[0]!.reason).toBe("garde_refusee");
  });
});
