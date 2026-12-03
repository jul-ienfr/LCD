import { describe, expect, it } from "vitest";
import type {
  DepensePeriodeRapport,
  LogementAvecMandat,
  RapportsRepository,
  ReservationPeriodeRapport,
} from "@/application/ports/rapports-repository";
import type { RelevesRepository } from "@/application/ports/releves-repository";
import type { ReleveProprietaire } from "@/domain/releve-proprietaire";
import { GenererReleve, bornesPeriode } from "@/application/use-cases/generer-releve";

const TENANT = "[CARD_1]-8111-111111111111";
const PROPRIO = "user-proprio-1";

const mandats: LogementAvecMandat[] = [
  {
    logementId: "log-1",
    logementNom: "Villa A",
    proprietaireId: PROPRIO,
    proprietaireNom: "Jean Dupont",
    proprietaireEmail: "jean.dupont@lcd-parc.test",
    commissionBp: 2_000,
    chargesMensuellesCentimes: 0,
  },
];

/** Dépôt de rapports sans la méthode facultative de dépenses (FR-048). */
class RapportsSansDepenses implements RapportsRepository {
  async listerReservationsPeriode(): Promise<ReservationPeriodeRapport[]> {
    return [];
  }
  async listerLogementsAvecMandat(): Promise<LogementAvecMandat[]> {
    return mandats;
  }
}

/** Dépôt de rapports avec dépenses, dont une imputation inconnue. */
class RapportsAvecDepenses implements RapportsRepository {
  async listerReservationsPeriode(): Promise<ReservationPeriodeRapport[]> {
    return [];
  }
  async listerLogementsAvecMandat(): Promise<LogementAvecMandat[]> {
    return mandats;
  }
  async listerDepensesPeriode(): Promise<DepensePeriodeRapport[]> {
    return [
      {
        logementId: "log-1",
        proprietaireId: null,
        imputation: "bien",
        montantCentimes: 1_000,
        dateDepense: "2026-03-04",
      },
      {
        // Imputation inconnue : la dépense est ignorée, pas comptée.
        logementId: "log-1",
        proprietaireId: null,
        imputation: "inconnue",
        montantCentimes: 9_000,
        dateDepense: "2026-03-04",
      },
    ];
  }
}

class RelevesMemoire implements RelevesRepository {
  async enregistrer(
    _tenantId: string,
    releve: ReleveProprietaire,
  ): Promise<{ id: string; cree: boolean }> {
    return { id: releve.id, cree: true };
  }
  async trouverParId(): Promise<ReleveProprietaire | null> {
    return null;
  }
  async trouverParPeriode(): Promise<ReleveProprietaire | null> {
    return null;
  }
  async listerParProprietaire(): Promise<ReleveProprietaire[]> {
    return [];
  }
  async listerParTenant(): Promise<ReleveProprietaire[]> {
    return [];
  }
}

function input() {
  return {
    tenantId: TENANT,
    proprietaireId: PROPRIO,
    proprietaireNom: "Jean Dupont",
    moisDebut: "2026-03",
    periode: "mensuel" as const,
  };
}

describe("GenererReleve — bords", () => {
  it("refuse un mois de fin invalide", () => {
    // Mois sans jour calculable : `joursDuMois` lève avant la borne finale.
    expect(() => bornesPeriode("2026-03", "2026-13")).toThrow(
      /Mois invalide/,
    );
  });

  it("produit un relevé sans dépenses quand le dépôt ne les expose pas", async () => {
    const useCase = new GenererReleve(
      new RapportsSansDepenses(),
      new RelevesMemoire(),
    );
    const { releve } = await useCase.executer(input());
    expect(releve.lignes[0]?.chargesCentimes).toBe(0);
  });

  it("ignore une dépense à l'imputation inconnue", async () => {
    const useCase = new GenererReleve(
      new RapportsAvecDepenses(),
      new RelevesMemoire(),
    );
    const { releve } = await useCase.executer(input());
    // Seule la dépense « bien » valide est comptée (1 000), pas les 9 000.
    expect(releve.lignes[0]?.chargesCentimes).toBe(1_000);
  });
});
