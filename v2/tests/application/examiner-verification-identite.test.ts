import { describe, expect, it } from "vitest";
import type {
  FicheVerificationVue,
  FiltreVerifications,
  VerificationIdentiteRepository,
} from "@/application/ports/verification-identite-repository";
import { ExaminerVerificationIdentite } from "@/application/use-cases/examiner-verification-identite";
import { ErreurMetier } from "@/domain/erreurs";
import type {
  MiseAJourVerification,
  StatutVerificationIdentite,
} from "@/domain/verification-identite";

function fiche(
  surcharge: Partial<FicheVerificationVue> = {},
): FicheVerificationVue {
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
    telephone: "+33 6 12 34 56 78",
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
    ...surcharge,
  };
}

class DepotMemoire implements VerificationIdentiteRepository {
  constructor(public item: FicheVerificationVue | null) {}

  async listerPourVerification(
    _tenantId: string,
    _filtre?: FiltreVerifications,
  ): Promise<FicheVerificationVue[]> {
    return this.item ? [this.item] : [];
  }

  async trouverParId(
    tenantId: string,
    ficheId: string,
  ): Promise<FicheVerificationVue | null> {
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
      verificationStatut: miseAJour.statut as StatutVerificationIdentite,
      verifieLe: miseAJour.verifieLe,
      verifiePar: miseAJour.verifiePar,
      motifRefus: miseAJour.motifRefus,
    };
    return true;
  }
}

const date = new Date("2026-11-30T10:00:00Z");

describe("ExaminerVerificationIdentite", () => {
  it("valide une fiche complète", async () => {
    const depot = new DepotMemoire(fiche());
    const resultat = await new ExaminerVerificationIdentite(
      depot,
      () => date,
    ).executer({
      tenantId: "tenant-1",
      ficheId: "fiche-1",
      statut: "verifiee",
      verifiePar: "user-1",
    });

    expect(resultat.verificationStatut).toBe("verifiee");
    expect(resultat.verifiePar).toBe("user-1");
    expect(depot.item?.verificationStatut).toBe("verifiee");
  });

  it("enregistre un refus motivé", async () => {
    const depot = new DepotMemoire(fiche());
    const resultat = await new ExaminerVerificationIdentite(
      depot,
      () => date,
    ).executer({
      tenantId: "tenant-1",
      ficheId: "fiche-1",
      statut: "refusee",
      motifRefus: "Pièce expirée",
      verifiePar: "user-1",
    });

    expect(resultat.verificationStatut).toBe("refusee");
    expect(resultat.motifRefus).toBe("Pièce expirée");
  });

  it("refuse une fiche d'un autre tenant", async () => {
    const depot = new DepotMemoire(fiche());
    await expect(
      new ExaminerVerificationIdentite(depot, () => date).executer({
        tenantId: "tenant-2",
        ficheId: "fiche-1",
        statut: "verifiee",
        verifiePar: "user-1",
      }),
    ).rejects.toBeInstanceOf(ErreurMetier);
  });

  it("refuse une fiche déjà vérifiée", async () => {
    const depot = new DepotMemoire(fiche({ verificationStatut: "verifiee" }));
    await expect(
      new ExaminerVerificationIdentite(depot, () => date).executer({
        tenantId: "tenant-1",
        ficheId: "fiche-1",
        statut: "refusee",
        motifRefus: "Nouveau contrôle",
        verifiePar: "user-1",
      }),
    ).rejects.toThrow(/déjà vérifiée/);
  });

  it("signale une écriture concurrente", async () => {
    class Conflit extends DepotMemoire {
      override async decider(): Promise<boolean> {
        return false;
      }
    }
    const depot = new Conflit(fiche());
    await expect(
      new ExaminerVerificationIdentite(depot, () => date).executer({
        tenantId: "tenant-1",
        ficheId: "fiche-1",
        statut: "verifiee",
        verifiePar: "user-1",
      }),
    ).rejects.toThrow(/modifiée entre-temps/);
  });
});
