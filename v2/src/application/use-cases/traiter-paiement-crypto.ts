import { ErreurMetier } from "@/domain/erreurs";
import type { DetailsCrypto } from "@/domain/paiement";
import type { EcheancesPaiementRepository } from "../ports/echeances-paiement-repository";
import type { FactureRepository } from "../ports/facture-repository";
import type { EvenementCrypto } from "../ports/paiement-crypto";
import type { PaiementRepository } from "../ports/paiement-repository";
import { EnregistrerPaiement } from "./enregistrer-paiement";

/**
 * Enregistre un paiement crypto confirmé par BTCPay. Idempotent par
 * `btcpay-<invoiceId>` (contrainte unique tenant + ref).
 */
export class TraiterPaiementCrypto {
  constructor(
    private readonly paiements: PaiementRepository,
    private readonly factures: FactureRepository,
    private readonly echeances?: EcheancesPaiementRepository,
  ) {}

  async executer(evenement: EvenementCrypto) {
    if (evenement.statut !== "confirme") {
      return { ignore: true as const };
    }
    const tenantId = evenement.metadata.tenant_id;
    const echeanceId = evenement.metadata.echeance_id;
    const factureId = evenement.metadata.facture_id;
    if (!tenantId) {
      throw new ErreurMetier(
        "PAIEMENT_INVALIDE",
        "Webhook BTCPay sans tenant_id.",
      );
    }
    if (!echeanceId && !factureId) {
      throw new ErreurMetier(
        "PAIEMENT_INVALIDE",
        "Webhook BTCPay sans facture_id ni echeance_id.",
      );
    }

    const crypto: DetailsCrypto = {
      fournisseur: "btcpay",
      actif: evenement.actif,
      reseau: evenement.reseau,
      montantCrypto: evenement.montantCrypto,
      tauxEur: evenement.tauxEur,
      dateTaux: evenement.dateTaux,
      sourceTaux: evenement.sourceTaux,
      txid: evenement.txid,
      adresse: evenement.adresse,
      confirmations: evenement.confirmations,
      statut: evenement.statut,
      fraisReseauCentimes: evenement.fraisReseauCentimes,
    };
    const ref = `btcpay-${evenement.factureId.replace(/[^A-Za-z0-9-]/g, "-")}`.slice(
      0,
      64,
    );
    const datePaiement = new Date().toISOString().slice(0, 10);

    if (echeanceId) {
      if (!this.echeances) {
        throw new ErreurMetier(
          "PAIEMENT_INVALIDE",
          "Échéancier indisponible pour ce webhook.",
        );
      }
      const echeance = await this.echeances.trouverParId(tenantId, echeanceId);
      if (!echeance) {
        throw new ErreurMetier(
          "PAIEMENT_INVALIDE",
          "Échéance BTCPay inconnue.",
        );
      }
      const resultat = await this.paiements.creer({
        tenantId,
        factureId: null,
        reservationId: echeance.reservationId,
        echeanceId: echeance.id,
        externalId: evenement.factureId,
        ref,
        montantCentimes: evenement.montantEurCentimes,
        mode: "crypto",
        fournisseur: "btcpay",
        crypto,
        datePaiement,
        reference: evenement.txid,
        notes: `BTCPay · ${evenement.actif} ${evenement.montantCrypto}`,
      });
      if (echeance.statut !== "paye") {
        await this.echeances.marquerPaye(
          tenantId,
          echeance.id,
          resultat.paiement.id,
        );
      }
      return {
        ignore: false as const,
        cree: resultat.cree,
        paiement: resultat.paiement,
        facture: null,
        resteCentimes: 0,
      };
    }

    const resultat = await new EnregistrerPaiement(
      this.paiements,
      this.factures,
    ).executer({
      tenantId,
      factureId: factureId as string,
      ref,
      montantCentimes: evenement.montantEurCentimes,
      mode: "crypto",
      fournisseur: "btcpay",
      crypto,
      datePaiement,
      reference: evenement.txid,
      notes: `BTCPay · ${evenement.actif} ${evenement.montantCrypto}`,
    });

    return { ignore: false as const, ...resultat };
  }
}
