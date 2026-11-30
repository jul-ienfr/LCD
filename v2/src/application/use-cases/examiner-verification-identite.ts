import { ErreurMetier } from "@/domain/erreurs";
import {
  validerDecisionVerification,
  type MiseAJourVerification,
  type StatutVerificationIdentite,
} from "@/domain/verification-identite";
import type {
  FicheVerificationVue,
  VerificationIdentiteRepository,
} from "../ports/verification-identite-repository";

export interface ExaminerVerificationInput {
  tenantId: string;
  ficheId: string;
  statut: Extract<StatutVerificationIdentite, "verifiee" | "refusee">;
  motifRefus?: string | null;
  verifiePar: string;
}

/**
 * FR-055 — décision d'exploitant sur une fiche de police.
 *
 * La fiche est relue sous le tenant avant toute écriture : aucun identifiant
 * fourni par le formulaire ne peut viser une fiche d'un autre espace.
 */
export class ExaminerVerificationIdentite {
  constructor(
    private readonly fiches: VerificationIdentiteRepository,
    private readonly maintenant: () => Date = () => new Date(),
  ) {}

  async executer(input: ExaminerVerificationInput): Promise<FicheVerificationVue> {
    const fiche = await this.fiches.trouverParId(input.tenantId, input.ficheId);
    if (!fiche) {
      throw new ErreurMetier(
        "VERIFICATION_IDENTITE_INVALIDE",
        "Fiche de police introuvable.",
      );
    }
    if (fiche.verificationStatut === "verifiee") {
      throw new ErreurMetier(
        "VERIFICATION_IDENTITE_INVALIDE",
        "Cette identité est déjà vérifiée.",
      );
    }

    const miseAJour: MiseAJourVerification = validerDecisionVerification(fiche, {
      statut: input.statut,
      motifRefus: input.motifRefus,
      verifiePar: input.verifiePar,
      verifieLe: this.maintenant(),
    });

    const appliquee = await this.fiches.decider(
      input.tenantId,
      fiche.id,
      miseAJour,
    );
    if (!appliquee) {
      throw new ErreurMetier(
        "VERIFICATION_IDENTITE_INVALIDE",
        "La vérification a été modifiée entre-temps. Rechargez la page.",
      );
    }

    return {
      ...fiche,
      verificationStatut: miseAJour.statut,
      verifieLe: miseAJour.verifieLe,
      verifiePar: miseAJour.verifiePar,
      motifRefus: miseAJour.motifRefus,
    };

  }
}
