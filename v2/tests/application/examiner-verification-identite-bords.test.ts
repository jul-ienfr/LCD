import { describe, expect, it } from "vitest";
import { ExaminerVerificationIdentite } from "@/application/use-cases/examiner-verification-identite";
import type {
  FicheVerificationVue,
  VerificationIdentiteRepository,
} from "@/application/ports/verification-identite-repository";
import type { MiseAJourVerification } from "@/domain/verification-identite";

/**
 * Examiner une vérification d'identité — cas limites (couverture 100 %,
 * FR-030) : horloge par défaut (aucune injection).
 */

function fiche(): FicheVerificationVue {
  return {
    id: "fiche-1",
    tenantId: "tenant-1",
    reservationId: "resa-1",
    ref: "POL-1",
    nom: "Martin",
    prenoms: "Julie",
    nationalite: "Française",
    dateNaissance: "1988-04-12",
    lieuNaissance: "Lyon",
    domicile: "12 rue des Fleurs, 69003 Lyon",
    telephone: "0612345678",
    email: null,
    verificationStatut: "non_verifiee",
    verifieLe: null,
    verifiePar: null,
    motifRefus: null,
    reservationRef: "RESA-1",
    clientNom: "Julie Martin",
    debut: "2026-12-01",
    fin: "2026-12-05",
    logementNom: "Studio Lyon",
  };
}

class Depot implements VerificationIdentiteRepository {
  constructor(private item: FicheVerificationVue | null) {}

  async listerPourVerification(): Promise<FicheVerificationVue[]> {
    return this.item ? [this.item] : [];
  }

  async trouverParId(tenantId: string, ficheId: string): Promise<FicheVerificationVue | null> {
    if (!this.item) return null;
    if (this.item.tenantId !== tenantId || this.item.id !== ficheId) return null;
    return this.item;
  }

  async decider(
    _tenantId: string,
    _ficheId: string,
    miseAJour: MiseAJourVerification,
  ): Promise<boolean> {
    if (!this.item || this.item.verificationStatut === "verifiee") return false;
    this.item = {
      ...this.item,
      verificationStatut: miseAJour.statut,
      verifieLe: miseAJour.verifieLe,
      verifiePar: miseAJour.verifiePar,
      motifRefus: miseAJour.motifRefus,
    };
    return true;
  }
}

describe("ExaminerVerificationIdentite — cas limites", () => {
  it("utilise l'horloge par défaut quand aucune n'est injectée", async () => {
    const depot = new Depot(fiche());
    const avant = Date.now();

    const resultat = await new ExaminerVerificationIdentite(depot).executer({
      tenantId: "tenant-1",
      ficheId: "fiche-1",
      statut: "verifiee",
      verifiePar: "user-1",
    });

    expect(resultat.verificationStatut).toBe("verifiee");
    expect(resultat.verifieLe).toBeInstanceOf(Date);
    expect(resultat.verifieLe!.getTime()).toBeGreaterThanOrEqual(avant - 1000);
  });
});
