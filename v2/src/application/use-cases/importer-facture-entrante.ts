import { createHash } from "node:crypto";
import { ErreurMetier } from "@/domain/erreurs";
import {
  analyserFactureEntrante,
  type FactureEntrante,
} from "@/domain/facture-entrante";
import type { FacturationElectroniqueRepository } from "../ports/facturation-electronique-repository";

export interface ImporterFactureEntranteInput {
  tenantId: string;
  xml: string;
}

/**
 * Importe une facture fournisseur électronique (Factur-X/CII ou UBL) dans le
 * SaaS (spec 011, FR-013, T044). L'empreinte SHA-256 du contenu rend l'import
 * idempotent : le même fichier réimporté renvoie la facture existante.
 */
export class ImporterFactureEntrante {
  constructor(private readonly electronique: FacturationElectroniqueRepository) {}

  async executer(
    input: ImporterFactureEntranteInput,
  ): Promise<{ facture: FactureEntrante; creee: boolean }> {
    let analysee;
    try {
      analysee = analyserFactureEntrante(input.xml);
    } catch (error) {
      throw new ErreurMetier(
        "FACTURE_ENTRANTE_INVALIDE",
        `Facture électronique illisible : ${String(error)}`,
      );
    }
    const empreinte = createHash("sha256").update(input.xml).digest("hex");
    const existante =
      await this.electronique.trouverEntranteParEmpreinte(
        input.tenantId,
        empreinte,
      );
    if (existante) return { facture: existante, creee: false };
    const facture = await this.electronique.creerEntrante({
      tenantId: input.tenantId,
      empreinte,
      contenuXml: input.xml,
      ...analysee,
    });
    return { facture, creee: true };
  }
}
