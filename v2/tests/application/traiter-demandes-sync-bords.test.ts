import { describe, expect, it, vi } from "vitest";
import {
  TraiterDemandesSync,
  type ResultatCycleDemande,
} from "@/application/use-cases/traiter-demandes-sync";
import { DemandeSyncRepositoryMemoire } from "../helpers/demande-sync-repository-memoire";

/**
 * Traitement de la file de synchronisation — cas d'échec (couverture 100 %,
 * FR-030).
 */

const CIBLE = { tenantId: "tenant-1", logementId: "logement-1" };

function resultat(
  valeurs: Partial<ResultatCycleDemande> = {},
): ResultatCycleDemande {
  return {
    total: 1,
    erreurs: 0,
    verrouille: false,
    ownerDisponible: true,
    details: [{ statut: "ok", message: null }],
    ...valeurs,
  };
}

describe("TraiterDemandesSync — cas d'échec", () => {
  it("signale une absence de demande pour une cible précise", async () => {
    const depot = new DemandeSyncRepositoryMemoire();
    const traiteur = new TraiterDemandesSync(
      {
        ...depot,
        trouver: async () => undefined,
      } as never,
      vi.fn(async () => resultat()),
    );
    const resultatTraitement = await traiteur.executer(CIBLE);
    expect(resultatTraitement).toMatchObject({
      total: 0,
      ownerDisponible: false,
    });
  });

  it("ignore une cible sans ligne enregistrée", async () => {
    const depot = new DemandeSyncRepositoryMemoire();
    const traiteur = new TraiterDemandesSync(depot, vi.fn(async () => resultat()));
    const resultatTraitement = await traiteur.executer(CIBLE);
    expect(resultatTraitement).toMatchObject({
      total: 0,
      reussies: 0,
      echecs: 0,
      ownerDisponible: true,
    });
  });

  it("ne traite aucune demande quand la file due est vide", async () => {
    const depot = new DemandeSyncRepositoryMemoire();
    const traiteur = new TraiterDemandesSync(depot, vi.fn(async () => resultat()));
    const resultatTraitement = await traiteur.executer({ limite: 0 });
    expect(resultatTraitement).toMatchObject({
      total: 0,
      reussies: 0,
      echecs: 0,
      ownerDisponible: true,
    });
  });

  it("borne la limite de file entre 1 et 100", async () => {
    const depot = new DemandeSyncRepositoryMemoire();
    const vues: number[] = [];
    const traiteur = new TraiterDemandesSync(
      {
        ...depot,
        listerDues: async (limite: number) => {
          vues.push(limite);
          return [];
        },
      } as never,
      vi.fn(async () => resultat()),
    );
    await traiteur.executer({ limite: 500 });
    await traiteur.executer({});
    expect(vues).toEqual([100, 20]);
  });

  it("conserve la demande quand le cycle lève une erreur", async () => {
    const depot = new DemandeSyncRepositoryMemoire();
    await depot.enregistrer(CIBLE.tenantId, CIBLE.logementId);
    const traiteur = new TraiterDemandesSync(depot, async () => {
      throw new Error("réseau coupé");
    });
    const resultatTraitement = await traiteur.executer(CIBLE);
    expect(resultatTraitement.echecs).toBe(1);
    expect([...depot.lignes.values()][0]?.derniereErreur).toBe("réseau coupé");
  });

  it("conserve la demande quand le cycle lève une valeur non-Error", async () => {
    const depot = new DemandeSyncRepositoryMemoire();
    await depot.enregistrer(CIBLE.tenantId, CIBLE.logementId);
    const traiteur = new TraiterDemandesSync(depot, async () => {
      throw "panne";
    });
    const resultatTraitement = await traiteur.executer(CIBLE);
    expect([...depot.lignes.values()][0]?.derniereErreur).toBe("Erreur inconnue.");
    expect(resultatTraitement.echecs).toBe(1);
  });

  it("signale un owner indisponible rapporté par le cycle", async () => {
    const depot = new DemandeSyncRepositoryMemoire();
    await depot.enregistrer(CIBLE.tenantId, CIBLE.logementId);
    const traiteur = new TraiterDemandesSync(depot, async () =>
      resultat({ ownerDisponible: false }),
    );
    const resultatTraitement = await traiteur.executer(CIBLE);
    expect(resultatTraitement.echecs).toBe(1);
    expect([...depot.lignes.values()][0]?.derniereErreur).toBe(
      "Connexion owner indisponible.",
    );
  });

  it("échec sans message détaillé : message générique", async () => {
    const depot = new DemandeSyncRepositoryMemoire();
    await depot.enregistrer(CIBLE.tenantId, CIBLE.logementId);
    const traiteur = new TraiterDemandesSync(depot, async () =>
      resultat({ erreurs: 1, details: [] }),
    );
    const resultatTraitement = await traiteur.executer(CIBLE);
    expect(resultatTraitement.echecs).toBe(1);
    expect([...depot.lignes.values()][0]?.derniereErreur).toBe(
      "Erreur pendant la synchronisation.",
    );
  });

  it("conserve la demande quand le marquage traité échoue", async () => {
    const depot = new DemandeSyncRepositoryMemoire();
    await depot.enregistrer(CIBLE.tenantId, CIBLE.logementId);
    const traiteur = new TraiterDemandesSync(depot, async () => resultat());
    const sansMarquage = new TraiterDemandesSync(
      {
        trouver: depot.trouver.bind(depot),
        listerDues: depot.listerDues.bind(depot),
        marquerTraitee: async () => {
          throw new Error("verrou concurrent");
        },
        marquerEchec: depot.marquerEchec.bind(depot),
      } as never,
      async () => resultat(),
    );
    const resultatTraitement = await sansMarquage.executer(CIBLE);
    expect(resultatTraitement.echecs).toBe(1);
    void traiteur;
  });

  it("ne lève pas quand le marquage d'échec échoue lui-même", async () => {
    const depot = new DemandeSyncRepositoryMemoire();
    await depot.enregistrer(CIBLE.tenantId, CIBLE.logementId);
    const traiteur = new TraiterDemandesSync(
      {
        trouver: depot.trouver.bind(depot),
        listerDues: depot.listerDues.bind(depot),
        marquerTraitee: depot.marquerTraitee.bind(depot),
        marquerEchec: async () => {
          throw new Error("base indisponible");
        },
      } as never,
      async () => {
        throw new Error("réseau coupé");
      },
    );
    const resultatTraitement = await traiteur.executer(CIBLE);
    expect(resultatTraitement.echecs).toBe(1);
  });
});