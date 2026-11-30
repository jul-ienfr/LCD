import { afterEach, describe, expect, it, vi } from "vitest";
import {
  RETENTION_DEPENSES_MOIS,
  RETENTION_EVENEMENTS_CANAL_JOURS,
  RETENTION_EXECUTIONS_AUTOMATISATION_JOURS,
  RETENTION_JOBS_OUTBOX_JOURS,
  RETENTION_JOURNAUX_APPLICATIFS_JOURS,
  RETENTION_LIVRAISONS_WEBHOOK_JOURS,
  RETENTION_POINTAGES_MOIS,
  RETENTION_TENTATIVES_CONNEXION_JOURS,
  RETENTION_VALIDATIONS_MOIS,
} from "@/domain/retention";
import { env } from "@/lib/env";
import {
  LOT_PURGE_DEPENSES,
  purgerDepensesRgpd,
  purgerRetentions,
  type PurgeRetention,
} from "@/lib/server/retention";

afterEach(() => {
  vi.restoreAllMocks();
});

function espionnes() {
  return {
    audit: vi.fn<PurgeRetention>().mockResolvedValue(2),
    evenementsCanal: vi.fn<PurgeRetention>().mockResolvedValue(3),
    livraisonsWebhook: vi.fn<PurgeRetention>().mockResolvedValue(4),
    executionsAutomatisation: vi.fn<PurgeRetention>().mockResolvedValue(5),
    tentativesConnexion: vi.fn<PurgeRetention>().mockResolvedValue(6),
    journauxApplicatifs: vi.fn<PurgeRetention>().mockResolvedValue(7),
    jobsOutbox: vi.fn<PurgeRetention>().mockResolvedValue(8),
    depenses: vi.fn<PurgeRetention>().mockResolvedValue(9),
    pointages: vi.fn<PurgeRetention>().mockResolvedValue(10),
    validations: vi.fn<PurgeRetention>().mockResolvedValue(11),
  };
}

describe("purges de rétention bornée (FR-015/FR-053)", () => {
  it("purge les familles déclarées et remonte les compteurs", async () => {
    const injections = espionnes();

    const resultat = await purgerRetentions(injections);

    expect(resultat).toEqual({
      audit: 2,
      evenementsCanal: 3,
      livraisonsWebhook: 4,
      executionsAutomatisation: 5,
      tentativesConnexion: 6,
      journauxApplicatifs: 7,
      jobsOutbox: 8,
      depenses: 9,
      pointages: 10,
      validations: 11,
      echecs: [],
    });
  });

  it("applique à chaque famille sa rétention déclarée", async () => {
    const injections = espionnes();

    await purgerRetentions(injections);

    // L'audit suit la rétention configurée (plancher 365 jours côté SQL).
    expect(injections.audit).toHaveBeenCalledWith(env.AUDIT_RETENTION_JOURS);
    expect(env.AUDIT_RETENTION_JOURS).toBeGreaterThanOrEqual(365);
    expect(injections.evenementsCanal).toHaveBeenCalledWith(
      RETENTION_EVENEMENTS_CANAL_JOURS,
    );
    expect(injections.livraisonsWebhook).toHaveBeenCalledWith(
      RETENTION_LIVRAISONS_WEBHOOK_JOURS,
    );
    expect(injections.executionsAutomatisation).toHaveBeenCalledWith(
      RETENTION_EXECUTIONS_AUTOMATISATION_JOURS,
    );
    expect(injections.tentativesConnexion).toHaveBeenCalledWith(
      RETENTION_TENTATIVES_CONNEXION_JOURS,
    );
    expect(injections.journauxApplicatifs).toHaveBeenCalledWith(
      RETENTION_JOURNAUX_APPLICATIFS_JOURS,
    );
    expect(injections.jobsOutbox).toHaveBeenCalledWith(
      RETENTION_JOBS_OUTBOX_JOURS,
    );
    expect(injections.depenses).toHaveBeenCalledWith(RETENTION_DEPENSES_MOIS);
    expect(injections.pointages).toHaveBeenCalledWith(
      RETENTION_POINTAGES_MOIS,
    );
    expect(injections.validations).toHaveBeenCalledWith(
      RETENTION_VALIDATIONS_MOIS,
    );
  });

  it("une purge en échec ne bloque pas les autres familles", async () => {
    const injections = espionnes();
    injections.evenementsCanal.mockRejectedValue(new Error("verrou"));
    injections.tentativesConnexion.mockRejectedValue(new Error("timeout"));
    injections.depenses.mockRejectedValue(new Error("stockage"));

    const resultat = await purgerRetentions(injections);

    expect(resultat.echecs).toEqual([
      "evenements_canal",
      "tentatives_connexion",
      "depenses",
    ]);
    expect(resultat.audit).toBe(2);
    expect(resultat.livraisonsWebhook).toBe(4);
    expect(resultat.executionsAutomatisation).toBe(5);
    expect(resultat.journauxApplicatifs).toBe(7);
    expect(resultat.jobsOutbox).toBe(8);
    expect(resultat.pointages).toBe(10);
    expect(resultat.validations).toBe(11);
    expect(resultat.evenementsCanal).toBe(0);
    expect(resultat.tentativesConnexion).toBe(0);
    expect(resultat.depenses).toBe(0);
    // Toutes les familles ont été tentées, dans l'ordre du référentiel.
    for (const injection of Object.values(injections)) {
      expect(injection).toHaveBeenCalledTimes(1);
    }
  });

  it("conserve les compteurs d'une purge partielle et remonte l'échec", async () => {
    const injections = espionnes();
    injections.depenses.mockResolvedValue({
      supprimees: 4,
      echecs: ["depenses.justificatifs"],
    });

    const resultat = await purgerRetentions(injections);

    expect(resultat.depenses).toBe(4);
    expect(resultat.echecs).toEqual(["depenses.justificatifs"]);
    expect(resultat.pointages).toBe(10);
  });

  it("reste idempotent : un second passage sans lignes ne supprime rien", async () => {
    const injections = espionnes();
    for (const injection of Object.values(injections)) {
      injection.mockResolvedValue(0);
    }

    const resultat = await purgerRetentions(injections);

    expect(resultat.echecs).toEqual([]);
    expect(
      resultat.audit +
        resultat.evenementsCanal +
        resultat.livraisonsWebhook +
        resultat.executionsAutomatisation +
        resultat.tentativesConnexion +
        resultat.journauxApplicatifs +
        resultat.jobsOutbox +
        resultat.depenses +
        resultat.pointages +
        resultat.validations,
    ).toBe(0);
  });
});

describe("rétentions déclarées (FR-015/FR-053)", () => {
  it("borne chaque famille à une durée finie et positive", () => {
    for (const jours of [
      RETENTION_EVENEMENTS_CANAL_JOURS,
      RETENTION_LIVRAISONS_WEBHOOK_JOURS,
      RETENTION_EXECUTIONS_AUTOMATISATION_JOURS,
      RETENTION_TENTATIVES_CONNEXION_JOURS,
      RETENTION_JOURNAUX_APPLICATIFS_JOURS,
      RETENTION_JOBS_OUTBOX_JOURS,
    ]) {
      expect(Number.isInteger(jours)).toBe(true);
      expect(jours).toBeGreaterThan(0);
      expect(jours).toBeLessThanOrEqual(365);
    }
    for (const mois of [
      RETENTION_DEPENSES_MOIS,
      RETENTION_POINTAGES_MOIS,
      RETENTION_VALIDATIONS_MOIS,
    ]) {
      expect(Number.isInteger(mois)).toBe(true);
      expect(mois).toBeGreaterThan(0);
      expect(mois).toBeLessThanOrEqual(120);
    }
  });

  it("garde les traces d'intégration plus longtemps que l'anti-abus", () => {
    expect(RETENTION_EVENEMENTS_CANAL_JOURS).toBeGreaterThan(
      RETENTION_TENTATIVES_CONNEXION_JOURS,
    );
  });
});

describe("purge des dépenses et justificatifs (FR-053)", () => {
  it("supprime le fichier avant la ligne et retente les fichiers en échec", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const operations: string[] = [];
    const supprimer = vi.fn(async (ids: string[]) => {
      operations.push(`db:${ids.join(",")}`);
      return ids.length;
    });
    const supprimerFichier = vi.fn(async (cle: string) => {
      operations.push(`fichier:${cle}`);
      if (cle === "justificatif/c") throw new Error("stockage indisponible");
    });
    const marquerEchec = vi.fn(async (id: string) => {
      operations.push(`echec:${id}`);
    });

    const resultat = await purgerDepensesRgpd(120, {
      lister: vi.fn().mockResolvedValue([
        { id: "a", tenantId: "t1", justificatifCle: "justificatif/a" },
        { id: "b", tenantId: "t1", justificatifCle: null },
        { id: "c", tenantId: "t1", justificatifCle: "justificatif/c" },
      ]),
      supprimer,
      supprimerFichier,
      marquerEchec,
    });

    expect(resultat).toEqual({
      supprimees: 2,
      echecs: ["depenses.justificatifs"],
    });
    expect(supprimer).toHaveBeenCalledWith(["a", "b"]);
    expect(marquerEchec).toHaveBeenCalledWith("c");
    expect(operations).toEqual([
      "fichier:justificatif/a",
      "fichier:justificatif/c",
      "echec:c",
      "db:a,b",
    ]);
  });

  it("borne le lot et ne touche pas la base si aucun fichier n'est nettoyé", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const lister = vi.fn().mockResolvedValue([
      { id: "a", tenantId: "t1", justificatifCle: "justificatif/a" },
    ]);
    const supprimer = vi.fn();
    const marquerEchec = vi.fn(async () => {});

    const resultat = await purgerDepensesRgpd(120, {
      lister,
      supprimer,
      supprimerFichier: vi.fn().mockRejectedValue(new Error("refus")),
      marquerEchec,
    });

    expect(lister).toHaveBeenCalledWith(120, LOT_PURGE_DEPENSES);
    expect(marquerEchec).toHaveBeenCalledWith("a");
    expect(LOT_PURGE_DEPENSES).toBeLessThanOrEqual(1000);
    expect(supprimer).not.toHaveBeenCalled();
    expect(resultat).toEqual({
      supprimees: 0,
      echecs: ["depenses.justificatifs"],
    });
  });

  it("continue les autres lignes si le marquage d'un échec échoue", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const supprimer = vi.fn(async (ids: string[]) => ids.length);

    const resultat = await purgerDepensesRgpd(120, {
      lister: vi.fn().mockResolvedValue([
        { id: "a", tenantId: "t1", justificatifCle: "justificatif/a" },
        { id: "b", tenantId: "t1", justificatifCle: null },
      ]),
      supprimer,
      supprimerFichier: vi.fn().mockRejectedValue(new Error("refus")),
      marquerEchec: vi.fn().mockRejectedValue(new Error("base indisponible")),
    });

    expect(supprimer).toHaveBeenCalledWith(["b"]);
    expect(resultat).toEqual({
      supprimees: 1,
      echecs: ["depenses.justificatifs"],
    });
  });
});
