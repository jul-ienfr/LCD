import type {
  FicheAVerifier,
  MiseAJourVerification,
  StatutVerificationIdentite,
} from "@/domain/verification-identite";

/** Fiche de police enrichie du séjour et du logement, pour l'écran staff. */
export interface FicheVerificationVue extends FicheAVerifier {
  reservationRef: string;
  clientNom: string | null;
  debut: string;
  fin: string;
  logementNom: string;
}

export interface FiltreVerifications {
  du?: string;
  au?: string;
  statut?: StatutVerificationIdentite;
  limite?: number;
}

export interface VerificationIdentiteRepository {
  listerPourVerification(
    tenantId: string,
    filtre?: FiltreVerifications,
  ): Promise<FicheVerificationVue[]>;
  trouverParId(
    tenantId: string,
    ficheId: string,
  ): Promise<FicheVerificationVue | null>;
  /**
   * Applique une décision. Retourne `false` si la fiche est déjà vérifiée :
   * une validation ne peut pas être écrasée silencieusement.
   */
  decider(
    tenantId: string,
    ficheId: string,
    miseAJour: MiseAJourVerification,
  ): Promise<boolean>;
}
