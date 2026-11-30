import { ErreurMetier } from "@/domain/erreurs";
import {
  validerProfilPrestataire,
  type ProfilPrestataire,
} from "@/domain/prestataire";
import type { PrestataireRepository } from "../ports/prestataire-repository";

export interface EnregistrerProfilPrestataireInput {
  tenantId: string;
  userId: string;
  telephone?: string | null;
  specialites?: readonly string[];
  tarifHoraireCentimes?: number | null;
  zoneIds?: readonly string[];
}

/**
 * FR-049 — valide l'annuaire avant écriture. Le repository revérifie que le
 * compte est bien un prestataire du tenant et que chaque zone lui appartient.
 */
export class EnregistrerProfilPrestataire {
  constructor(private readonly prestataires: PrestataireRepository) {}

  async executer(
    input: EnregistrerProfilPrestataireInput,
  ): Promise<ProfilPrestataire> {
    if (!input.userId.trim()) {
      throw new ErreurMetier(
        "PRESTATAIRE_INVALIDE",
        "Choisissez un prestataire.",
      );
    }
    const existant = await this.prestataires.trouver(
      input.tenantId,
      input.userId,
    );
    if (!existant) {
      throw new ErreurMetier(
        "PRESTATAIRE_INVALIDE",
        "Prestataire introuvable ou inactif.",
      );
    }

    const valide = validerProfilPrestataire(input);
    return this.prestataires.enregistrer({
      tenantId: input.tenantId,
      userId: input.userId,
      ...valide,
    });
  }
}
