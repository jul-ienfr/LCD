import { describe, expect, it } from "vitest";
import { ImporterRecommandations } from "@/application/use-cases/importer-recommandations";
import type { PricingPort, RecommandationPartenaire } from "@/application/ports/pricing";
import { RecommandationsPrixRepositoryMemoire } from "../helpers/recommandations-prix-repository-memoire";
import { TarifRepositoryMemoire } from "../helpers/tarif-repository-memoire";

/**
 * Import des recommandations de prix — cas limites (couverture 100 %, FR-030) :
 * aucun partenaire disponible (repli sur le premier) et aucun jour retenu
 * (confiance moyenne nulle).
 */

const TENANT = "11111111-1111-4111-8111-111111111111";
const LOGEMENT = "22222222-aaaa-4bbb-8ccc-2222-4222-8222-222222222222";

function partenaire(
  recommandations: RecommandationPartenaire[],
  disponible: boolean,
): PricingPort {
  return {
    source: "partenaire",
    nom: "Indisponible",
    estDisponible: () => disponible,
    importer: async () => recommandations,
  };
}

async function contexte(recommandations: RecommandationPartenaire[]) {
  const recoRepo = new RecommandationsPrixRepositoryMemoire();
  const tarifs = new TarifRepositoryMemoire();
  const importateur = new ImporterRecommandations(recoRepo, tarifs, [
    partenaire(recommandations, false),
  ]);
  return { importateur };
}

describe("ImporterRecommandations — cas limites", () => {
  it("replie sur le premier partenaire quand aucun n'est disponible", async () => {
    const { importateur } = await contexte([
      { jour: "2026-12-24", prixCentimes: 15_000, confiance: 90, facteurs: [] },
    ]);

    const resultat = await importateur.executer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      debut: "2026-12-24",
      fin: "2026-12-25",
    });

    expect(resultat.nomPartenaire).toBe("Indisponible");
    expect(resultat.joursImportes).toBe(1);
    expect(resultat.confianceMoyenne).toBe(90);
  });

  it("retourne une confiance moyenne nulle quand tous les jours sont ignorés", async () => {
    const { importateur } = await contexte([
      { jour: "2026-12-24", prixCentimes: 15_000, confiance: 10, facteurs: [] },
      { jour: "2026-12-25", prixCentimes: 0, confiance: 90, facteurs: [] },
    ]);

    const resultat = await importateur.executer({
      tenantId: TENANT,
      logementId: LOGEMENT,
      debut: "2026-12-24",
      fin: "2026-12-26",
    });

    expect(resultat.joursImportes).toBe(0);
    expect(resultat.joursIgnores).toBe(2);
    expect(resultat.confianceMoyenne).toBeNull();
  });
});
