import { describe, expect, it } from "vitest";
import type { RecommandationsPrixRepository } from "@/application/ports/recommandations-prix-repository";
import type { TarifRepository } from "@/application/ports/tarif-repository";
import { AppliquerRecommandation } from "@/application/use-cases/appliquer-recommandation";
import { ImporterRecommandations } from "@/application/use-cases/importer-recommandations";
import type { PricingPort } from "@/application/ports/pricing";
import { courriel, LOGEMENT, TENANT } from "../helpers/identifiants-bords";
import { RecommandationsPrixRepositoryMemoire } from "../helpers/recommandations-prix-repository-memoire";
import { TarifRepositoryMemoire } from "../helpers/tarif-repository-memoire";

function partenaireLocal(): PricingPort {
  return {
    source: "partenaire",
    nom: "Local",
    estDisponible: () => true,
    importer: async () => [
      { jour: "2026-12-24", prixCentimes: 15_000, confiance: 90, facteurs: [] },
    ],
  };
}

async function preparer() {
  const recommandations = new RecommandationsPrixRepositoryMemoire();
  const tarifs = new TarifRepositoryMemoire();
  const importateur = new ImporterRecommandations(recommandations, tarifs, [
    partenaireLocal(),
  ]);
  await importateur.executer({
    tenantId: TENANT,
    logementId: LOGEMENT,
    debut: "2026-12-24",
    fin: "2026-12-25",
  });
  const [cible] = await recommandations.listerParPlage(TENANT, {
    logementId: LOGEMENT,
  });
  return { recommandations, tarifs, cible: cible! };
}

describe("AppliquerRecommandation — bords", () => {
  it("valide des bornes explicites et borne le prix recommandé", async () => {
    const { recommandations, tarifs, cible } = await preparer();
    const resultat = await new AppliquerRecommandation({
      recommandations,
      tarifs,
    }).executer({
      tenantId: TENANT,
      recommandationId: cible.id,
      bornes: { minCentimes: 5_000, maxCentimes: 12_000 },
      par: courriel("staff"),
    });

    expect(resultat.prixBorne).toBe(true);
    expect(resultat.prixAppliqueCentimes).toBe(12_000);
  });

  it("signale un échec d'écriture du tarif sans interrompre l'application", async () => {
    const { recommandations, cible } = await preparer();
    const tarifsEnPanne: TarifRepository = {
      ...new TarifRepositoryMemoire(),
      definir: async () => {
        throw new Error("tarif indisponible");
      },
      trouver: async () => null,
      listerParMois: async () => [],
    } as unknown as TarifRepository;

    const resultat = await new AppliquerRecommandation({
      recommandations,
      tarifs: tarifsEnPanne,
    }).executer({
      tenantId: TENANT,
      recommandationId: cible.id,
    });

    expect(resultat.tarifEcrit).toBe(false);
    expect(resultat.prixAppliqueCentimes).toBe(15_000);
  });

  it("pousse le prix vers le canal quand demandé", async () => {
    const { recommandations, tarifs, cible } = await preparer();
    const poussees: Array<{ debut: string; fin: string; prixCentimes: number }> = [];
    const resultat = await new AppliquerRecommandation({
      recommandations,
      tarifs,
      canal: {
        pousserPrix: async (input) => {
          poussees.push(input);
        },
      },
    }).executer({
      tenantId: TENANT,
      recommandationId: cible.id,
      pousserCanal: true,
    });

    expect(resultat.pousseeCanal).toBe("ok");
    expect(resultat.erreurCanal).toBeNull();
    expect(poussees).toEqual([
      { tenantId: TENANT, logementId: LOGEMENT, debut: "2026-12-24", fin: "2026-12-25", prixCentimes: 15_000 },
    ]);
  });

  it("signale une erreur canal qui n'est pas une Error", async () => {
    const { recommandations, tarifs, cible } = await preparer();
    const resultat = await new AppliquerRecommandation({
      recommandations,
      tarifs,
      canal: {
        pousserPrix: async () => {
          throw "panne brute";
        },
      },
    }).executer({
      tenantId: TENANT,
      recommandationId: cible.id,
      pousserCanal: true,
    });

    expect(resultat.pousseeCanal).toBe("echec");
    expect(resultat.erreurCanal).toBe("échec canal");
  });

  it("retombe sur la recommandation lue si le marquage ne renvoie rien", async () => {
    const { recommandations, tarifs, cible } = await preparer();
    const enPanne: RecommandationsPrixRepository = {
      enregistrerImport: recommandations.enregistrerImport.bind(recommandations),
      listerParPlage: recommandations.listerParPlage.bind(recommandations),
      trouverParJour: recommandations.trouverParJour.bind(recommandations),
      trouverParId: recommandations.trouverParId.bind(recommandations),
      marquerStatut: async () => null,
      prixAppliquesParJour: recommandations.prixAppliquesParJour.bind(recommandations),
    };

    const resultat = await new AppliquerRecommandation({
      recommandations: enPanne,
      tarifs,
    }).executer({
      tenantId: TENANT,
      recommandationId: cible.id,
    });

    expect(resultat.recommandation.id).toBe(cible.id);
    expect(resultat.recommandation.statut).toBe("proposee");
  });
});
