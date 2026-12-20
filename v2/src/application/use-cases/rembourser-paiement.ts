import {
  estRemboursement,
  montantRemboursable,
  montantPaiementValide,
  refPaiementValide,
  type Paiement,
} from "@/domain/paiement";
import { ErreurMetier } from "@/domain/erreurs";
import type { Paiement as PortPaiement } from "../ports/paiement";
import type { PaiementRepository } from "../ports/paiement-repository";

export interface RembourserPaiementInput {
  tenantId: string;
  paiementId: string;
  montantCentimes: number;
  /** Référence idempotente : un rejeu ne crée pas un second remboursement. */
  ref: string;
  motif: string;
  datePaiement?: string;
}

export interface ResultatRemboursementPaiement {
  remboursement: Paiement;
  dejaRembourse: boolean;
  remboursableRestantCentimes: number;
}

function jourISO(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * Rembourse tout ou partie d'un paiement encaissé.
 *
 * - Carte Stripe : le remboursement part par l'API (`refunds`), puis une ligne
 *   `type=remboursement` est écrite, rattachée au paiement d'origine.
 * - Virement, espèces, chèque : le remboursement est constaté (l'hôte l'a
 *   effectué) et la même ligne est écrite.
 * - Crypto : refusé ici ; le remboursement crypto est manuel et documenté
 *   dans `docs/ops/CRYPTO-COMPTA.md`.
 *
 * Un remboursement ne peut jamais dépasser ce qui reste remboursable.
 */
export class RembourserPaiement {
  constructor(
    private readonly paiements: PaiementRepository,
    private readonly port?: PortPaiement,
  ) {}

  async executer(
    input: RembourserPaiementInput,
  ): Promise<ResultatRemboursementPaiement> {
    if (!montantPaiementValide(input.montantCentimes)) {
      throw new ErreurMetier(
        "PAIEMENT_INVALIDE",
        "Le montant du remboursement doit être un entier positif en centimes.",
      );
    }
    const ref = input.ref.trim();
    if (!refPaiementValide(ref)) {
      throw new ErreurMetier(
        "PAIEMENT_INVALIDE",
        "La référence de remboursement est invalide.",
      );
    }
    const motif = input.motif.trim();
    if (motif.length < 2 || motif.length > 500) {
      throw new ErreurMetier(
        "PAIEMENT_INVALIDE",
        "Le motif doit faire 2 à 500 caractères.",
      );
    }

    const paiement = await this.paiements.trouverParId(
      input.tenantId,
      input.paiementId,
    );
    if (!paiement) {
      throw new ErreurMetier(
        "PAIEMENT_INVALIDE",
        "Ce paiement n'existe pas.",
      );
    }
    if (estRemboursement(paiement)) {
      throw new ErreurMetier(
        "PAIEMENT_INVALIDE",
        "Un remboursement ne peut pas être remboursé.",
      );
    }

    const dejaLa = await this.paiements.trouverParRef(input.tenantId, ref);
    if (dejaLa) {
      return {
        remboursement: dejaLa,
        dejaRembourse: true,
        remboursableRestantCentimes: await this.restant(
          input.tenantId,
          paiement,
        ),
      };
    }

    const remboursements = await this.paiements.listerRemboursements(
      input.tenantId,
      paiement.id,
    );
    const remboursable = montantRemboursable(paiement, remboursements);
    if (input.montantCentimes > remboursable) {
      throw new ErreurMetier(
        "PAIEMENT_INVALIDE",
        `Le remboursement dépasse le montant remboursable (${remboursable} centimes).`,
      );
    }

    if (paiement.mode === "crypto") {
      throw new ErreurMetier(
        "REMBOURSEMENT_MANUEL",
        "Un paiement crypto se rembourse manuellement : envoyez les fonds depuis le portefeuille, puis enregistrez un avoir.",
      );
    }

    let externalId: string | null = null;
    if (
      (paiement.mode === "cb" || paiement.mode === "stripe") &&
      paiement.externalId &&
      this.port?.rembourser
    ) {
      const resultat = await this.port.rembourser(
        paiement.externalId,
        input.montantCentimes,
      );
      if (resultat.statut === "echec") {
        throw new ErreurMetier(
          "REMBOURSEMENT_REFUSE",
          "Le prestataire de paiement a refusé le remboursement.",
        );
      }
      externalId = resultat.id || null;
    }

    const creation = await this.paiements.creer({
      tenantId: input.tenantId,
      factureId: paiement.factureId,
      reservationId: paiement.reservationId,
      echeanceId: null,
      externalId,
      ref,
      montantCentimes: input.montantCentimes,
      mode: paiement.mode,
      fournisseur: paiement.fournisseur,
      type: "remboursement",
      rembourseDe: paiement.id,
      motif,
      datePaiement: input.datePaiement ?? jourISO(),
      reference: paiement.ref,
      notes: `Remboursement de ${paiement.ref}`,
    });

    return {
      remboursement: creation.paiement,
      dejaRembourse: !creation.cree,
      remboursableRestantCentimes: Math.max(
        0,
        remboursable - input.montantCentimes,
      ),
    };
  }

  private async restant(
    tenantId: string,
    paiement: Paiement,
  ): Promise<number> {
    const remboursements = await this.paiements.listerRemboursements(
      tenantId,
      paiement.id,
    );
    return montantRemboursable(paiement, remboursements);
  }
}
