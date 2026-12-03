import { describe, expect, it } from "vitest";
import { ErreurMetier } from "@/domain/erreurs";
import type { DemandeSejourRepository } from "@/application/ports/demande-sejour-repository";
import type { DemandeSejour, StatutDemandeSejour } from "@/domain/demande-sejour";
import { QualifierDemande } from "@/application/use-cases/qualifier-demande";
import { DemandeSejourRepositoryMemoire } from "../helpers/demande-sejour-repository-memoire";

const TENANT = "11111111-1111-4111-8111-111111111111";

function demande(): DemandeSejour {
  const maintenant = new Date();
  return {
    id: "d1",
    tenantId: TENANT,
    ref: "DEM-0001",
    logementId: "l1",
    nom: "Camille",
    email: "camille@example.fr",
    telephone: null,
    arrivee: "2027-03-01",
    depart: "2027-03-03",
    voyageurs: 2,
    message: null,
    statut: "nouvelle",
    motifRefus: null,
    reservationId: null,
    source: "site",
    createdAt: maintenant,
    updatedAt: maintenant,
  };
}

/** Dépôt où `changerStatut` échoue malgré une demande trouvée. */
class DepotSansChangement implements DemandeSejourRepository {
  async creer(): Promise<DemandeSejour> {
    return demande();
  }
  async listerParTenant(): Promise<DemandeSejour[]> {
    return [];
  }
  async trouverParId(): Promise<DemandeSejour | null> {
    return demande();
  }
  async trouverParRef(): Promise<DemandeSejour | null> {
    return null;
  }
  async changerStatut(
    _tenantId: string,
    _id: string,
    _statut: StatutDemandeSejour,
    _motifRefus?: string | null,
  ): Promise<DemandeSejour | null> {
    return null;
  }
  async rattacherReservation(): Promise<DemandeSejour | null> {
    return null;
  }
}

describe("QualifierDemande — bords", () => {
  it("refuse une demande introuvable", async () => {
    const cas = new QualifierDemande(new DemandeSejourRepositoryMemoire());
    await expect(
      cas.executer({ tenantId: TENANT, demandeId: "absente", statut: "qualifiee" }),
    ).rejects.toBeInstanceOf(ErreurMetier);
  });

  it("signale l'échec d'écriture du statut", async () => {
    const cas = new QualifierDemande(new DepotSansChangement());
    await expect(
      cas.executer({ tenantId: TENANT, demandeId: "d1", statut: "qualifiee" }),
    ).rejects.toMatchObject({ code: "SITE_INVALIDE" });
  });
});
