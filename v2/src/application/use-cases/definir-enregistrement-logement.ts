import { ErreurMetier } from "@/domain/erreurs";
import {
  validerSaisieEnregistrement,
  type Logement,
} from "@/domain/logement";
import type { EnregistrementLogementRepository } from "../ports/logement-repository";

export interface DefinirEnregistrementInput {
  tenantId: string;
  logementId: string;
  numeroEnregistrement: string;
  enregistrementObligatoire: boolean;
}

/**
 * Enregistre le numéro d'enregistrement et l'obligation de la commune d'un
 * logement (spec 011, FR-015). Refuse une saisie invalide ou incompatible
 * avec une publication en cours, avec un code d'erreur traduit par la route.
 */
export class DefinirEnregistrementLogement {
  constructor(private readonly logements: EnregistrementLogementRepository) {}

  async executer(input: DefinirEnregistrementInput): Promise<Logement> {
    const logement = await this.logements.trouverParId(
      input.tenantId,
      input.logementId,
    );
    if (!logement) {
      throw new ErreurMetier("LOGEMENT_INTROUVABLE", "Logement introuvable.");
    }
    const resultat = validerSaisieEnregistrement({
      numeroEnregistrement: input.numeroEnregistrement,
      enregistrementObligatoire: input.enregistrementObligatoire,
      publie: logement.publication === "publiee",
    });
    if (!resultat.ok) {
      if (resultat.motif === "NUMERO_INVALIDE") {
        throw new ErreurMetier(
          "ENREGISTREMENT_INVALIDE",
          "Numéro d'enregistrement invalide (4 à 64 caractères : lettres, chiffres, tirets ou barres obliques).",
        );
      }
      throw new ErreurMetier(
        "ENREGISTREMENT_PUBLICATION",
        "Ce logement est publié : saisissez un numéro d'enregistrement valide ou dépubliez-le d'abord.",
      );
    }
    const misAJour = await this.logements.definirEnregistrement(
      input.tenantId,
      input.logementId,
      {
        numeroEnregistrement: resultat.numeroEnregistrement,
        enregistrementObligatoire: input.enregistrementObligatoire,
      },
    );
    if (!misAJour) {
      throw new ErreurMetier("LOGEMENT_INTROUVABLE", "Logement introuvable.");
    }
    return misAJour;
  }
}
