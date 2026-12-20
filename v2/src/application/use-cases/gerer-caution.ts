import { ErreurMetier } from "@/domain/erreurs";
import {
  montantCautionValide,
  montantRetenuValide,
  type Caution,
} from "@/domain/caution";
import type { CautionRepository } from "../ports/caution-repository";
import type { Paiement } from "../ports/paiement";

export interface PrendreEmpreinteInput {
  tenantId: string;
  reservationId: string;
  montantCentimes: number;
  emailClient?: string;
  /** Autorisation étendue demandée à Stripe (si la carte l'accepte). */
  autorisationEtendue?: boolean;
  /** Date de fin de validité connue ; sinon 7 j standard ou 30 j étendue. */
  expireLe?: Date;
  /** URLs de retour pour la variante hébergée Stripe Checkout. */
  successUrl?: string;
  cancelUrl?: string;
  /** Force une nouvelle autorisation même si une empreinte existe déjà. */
  forcer?: boolean;
}

const JOUR_MS = 86_400_000;

export interface CapturerCautionInput {
  tenantId: string;
  cautionId: string;
  montantRetenuCentimes: number;
  motif?: string | null;
}

/**
 * Cycle de vie de la caution par empreinte bancaire :
 * autorisation (aucun débit), capture partielle ou totale, libération.
 */
export class GererCaution {
  constructor(
    private readonly cautions: CautionRepository,
    private readonly paiement: Paiement,
  ) {}

  async prendreEmpreinte(input: PrendreEmpreinteInput): Promise<Caution> {
    return (await this.initierEmpreinte(input)).caution;
  }

  async initierEmpreinte(
    input: PrendreEmpreinteInput,
  ): Promise<{ caution: Caution; url: string | null }> {
    if (!montantCautionValide(input.montantCentimes)) {
      throw new ErreurMetier(
        "CAUTION_INVALIDE",
        "Le montant de la caution est invalide.",
      );
    }
    if (
      !this.paiement.creerEmpreinte &&
      !this.paiement.creerSessionEmpreinte
    ) {
      throw new ErreurMetier(
        "CAUTION_INVALIDE",
        "L'empreinte bancaire n'est pas disponible.",
      );
    }

    const modeAutorisation = input.autorisationEtendue
      ? "etendue"
      : "standard";
    const expireLe =
      input.expireLe ??
      new Date(
        Date.now() + (input.autorisationEtendue ? 30 : 7) * JOUR_MS,
      );

    const { caution, cree } = await this.cautions.creer({
      tenantId: input.tenantId,
      reservationId: input.reservationId,
      montantCentimes: input.montantCentimes,
      mode: "empreinte",
    });
    if (!cree && caution.empreinteId && !input.forcer) {
      return { caution, url: null };
    }
    // Une empreinte forcée remplace l'ancienne : c'est un renouvellement.
    const renouveleeLe = input.forcer ? new Date() : undefined;

    if (
      this.paiement.creerSessionEmpreinte &&
      input.successUrl &&
      input.cancelUrl
    ) {
      const session = await this.paiement.creerSessionEmpreinte({
        ref: caution.id,
        montantCentimes: input.montantCentimes,
        devise: "EUR",
        emailClient: input.emailClient,
        autorisationEtendue: input.autorisationEtendue,
        successUrl: input.successUrl,
        cancelUrl: input.cancelUrl,
        metadata: {
          tenant_id: input.tenantId,
          reservation_id: input.reservationId,
          caution_id: caution.id,
        },
      });
      const enregistree = await this.cautions.enregistrerEmpreinte(
        input.tenantId,
        caution.id,
        {
          empreinteId: session.id,
          empreinteStatut: "requires_capture",
          expireLe,
          modeAutorisation,
          renouveleeLe,
        },
      );
      if (!enregistree) {
        throw new ErreurMetier("CAUTION_INVALIDE", "Caution introuvable.");
      }
      return { caution: enregistree, url: session.url };
    }

    if (!this.paiement.creerEmpreinte) {
      throw new ErreurMetier(
        "CAUTION_INVALIDE",
        "L'empreinte bancaire n'est pas disponible.",
      );
    }

    const empreinte = await this.paiement.creerEmpreinte({
      ref: caution.id,
      montantCentimes: input.montantCentimes,
      devise: "EUR",
      emailClient: input.emailClient,
      autorisationEtendue: input.autorisationEtendue,
      metadata: {
        tenant_id: input.tenantId,
        reservation_id: input.reservationId,
        caution_id: caution.id,
      },
    });

    const enregistree = await this.cautions.enregistrerEmpreinte(
      input.tenantId,
      caution.id,
      {
        empreinteId: empreinte.id,
        empreinteStatut: empreinte.statut,
        expireLe,
        modeAutorisation,
        renouveleeLe,
      },
    );
    if (!enregistree) {
      throw new ErreurMetier("CAUTION_INVALIDE", "Caution introuvable.");
    }

    const resultat =
      (await this.cautions.changerStatut(input.tenantId, caution.id, {
        statut: "recue",
        dateReception: new Date().toISOString().slice(0, 10),
      })) ?? enregistree;
    return { caution: resultat, url: null };
  }

  async renouveler(
    input: PrendreEmpreinteInput,
  ): Promise<{ caution: Caution; url: string | null }> {
    const existante = await this.cautions.trouverParReservation(
      input.tenantId,
      input.reservationId,
    );
    if (existante?.empreinteId && this.paiement.annulerEmpreinte) {
      await this.paiement.annulerEmpreinte(existante.empreinteId);
    }
    return this.initierEmpreinte({ ...input, forcer: true });
  }

  async capturer(input: CapturerCautionInput): Promise<Caution> {
    const caution = await this.chargerAutorisation(input.tenantId, input.cautionId);

    if (
      input.montantRetenuCentimes > 0 &&
      !montantRetenuValide(input.montantRetenuCentimes, caution.montantCentimes)
    ) {
      throw new ErreurMetier(
        "CAUTION_INVALIDE",
        "Le montant retenu dépasse la caution.",
      );
    }
    if (!this.paiement.capturerEmpreinte) {
      throw new ErreurMetier(
        "CAUTION_INVALIDE",
        "La capture d'empreinte n'est pas disponible.",
      );
    }

    const capture = await this.paiement.capturerEmpreinte(
      caution.empreinteId as string,
      input.montantRetenuCentimes > 0
        ? input.montantRetenuCentimes
        : undefined,
    );
    await this.cautions.enregistrerCapture(input.tenantId, caution.id, {
      montantCaptureCentimes: capture.montantCentimes,
      empreinteStatut: capture.statut,
      captureLe: new Date(),
    });

    const statut = input.montantRetenuCentimes > 0 ? "retenue" : "restituee";
    return (
      (await this.cautions.changerStatut(input.tenantId, caution.id, {
        statut,
        dateRestitution:
          statut === "restituee" ? new Date().toISOString().slice(0, 10) : null,
        montantRetenuCentimes: input.montantRetenuCentimes,
        motifRetenue: input.motif ?? null,
      })) ?? caution
    );
  }

  async liberer(tenantId: string, cautionId: string): Promise<Caution> {
    const caution = await this.chargerAutorisation(tenantId, cautionId);

    if (this.paiement.annulerEmpreinte && caution.empreinteId) {
      await this.paiement.annulerEmpreinte(caution.empreinteId);
    }
    await this.cautions.enregistrerCapture(tenantId, caution.id, {
      montantCaptureCentimes: 0,
      empreinteStatut: "annulee",
      captureLe: new Date(),
    });
    return (
      (await this.cautions.changerStatut(tenantId, caution.id, {
        statut: "restituee",
        dateRestitution: new Date().toISOString().slice(0, 10),
        montantRetenuCentimes: 0,
      })) ?? caution
    );
  }

  private async chargerAutorisation(
    tenantId: string,
    cautionId: string,
  ): Promise<Caution> {
    const caution = await this.cautions.trouverParId(tenantId, cautionId);
    if (!caution) {
      throw new ErreurMetier("CAUTION_INVALIDE", "Cette caution n'existe pas.");
    }
    if (caution.statut !== "recue" || !caution.empreinteId) {
      throw new ErreurMetier(
        "CAUTION_INVALIDE",
        "Aucune empreinte active pour cette caution.",
      );
    }
    return caution;
  }
}
