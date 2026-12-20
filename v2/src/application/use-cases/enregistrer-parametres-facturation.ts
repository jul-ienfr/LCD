import { ErreurMetier } from "@/domain/erreurs";
import {
  formatsActifsValides,
  paysFacturationValide,
  type FormatElectronique,
  type ParametresFacturationElectronique,
} from "@/domain/facturation-electronique";
import type { FacturationElectroniqueRepository } from "../ports/facturation-electronique-repository";

export interface EnregistrerParametresFacturationInput {
  tenantId: string;
  pays: string;
  formats: string[];
}

/**
 * Choix des formats électroniques actifs et du pays de facturation par tenant
 * (spec 011, FR-014, T045). Un tenant étranger n'est jamais bloqué : son pays
 * est libre (code ISO à 2 lettres) et ses formats sont choisis parmi les trois
 * formats supportés.
 */
export class EnregistrerParametresFacturation {
  constructor(private readonly electronique: FacturationElectroniqueRepository) {}

  async executer(
    input: EnregistrerParametresFacturationInput,
  ): Promise<ParametresFacturationElectronique> {
    const pays = input.pays.trim().toUpperCase();
    if (!paysFacturationValide(pays)) {
      throw new ErreurMetier(
        "FACTURATION_INVALIDE",
        "Code pays invalide (2 lettres, ex. FR ou DE).",
      );
    }
    if (!formatsActifsValides(input.formats)) {
      throw new ErreurMetier(
        "FACTURATION_INVALIDE",
        "Choisissez au moins un format valide sans doublon (factur-x, ubl, cii).",
      );
    }
    return this.electronique.enregistrerParametres({
      tenantId: input.tenantId,
      pays,
      formats: input.formats as FormatElectronique[],
    });
  }
}
