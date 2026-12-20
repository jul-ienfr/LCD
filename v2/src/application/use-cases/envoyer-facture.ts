import { ErreurMetier } from "@/domain/erreurs";
import type { Facture } from "@/domain/facture";
import { creerTokenFacture } from "@/lib/facture-token";
import {
  messageFacture,
  messageRelanceFacture,
} from "@/lib/server/email-documents";
import type { EmailAttachment, EmailSender } from "../ports/email";
import type { FactureRepository } from "../ports/facture-repository";
import type { TenantRepository } from "../ports/tenant-repository";

export interface EnvoyerFactureInput {
  tenantId: string;
  factureId: string;
  baseUrl: string;
  email?: string | null;
  pieceJointe?: EmailAttachment | null;
  type?: "envoi" | "relance";
}

export interface ResultatEnvoiFacture {
  destinataire: string;
  lien: string;
}

function emailValide(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

export class EnvoyerFacture {
  constructor(
    private readonly factures: FactureRepository,
    private readonly tenants: TenantRepository,
    private readonly email: EmailSender,
  ) {}

  async executer(input: EnvoyerFactureInput): Promise<ResultatEnvoiFacture> {
    const facture = await this.factures.trouver(
      input.tenantId,
      input.factureId,
    );
    if (!facture) {
      throw new ErreurMetier("FACTURE_INVALIDE", "Facture introuvable.");
    }
    if (facture.statut !== "emise" && facture.statut !== "payee") {
      throw new ErreurMetier(
        "FACTURE_INVALIDE",
        "Émettez la facture avant de l'envoyer au client.",
      );
    }

    const relance = input.type === "relance";
    if (relance && facture.statut !== "emise") {
      throw new ErreurMetier(
        "FACTURE_INVALIDE",
        "Une relance ne concerne qu'une facture émise et non soldée.",
      );
    }

    const destinataire = (input.email ?? facture.clientEmail ?? "").trim();
    if (!destinataire || !emailValide(destinataire)) {
      throw new ErreurMetier(
        "EMAIL_INVALIDE",
        "Une adresse email client valide est requise.",
      );
    }

    const tenant = await this.tenants.trouver(input.tenantId);
    const nomTenant = tenant?.nom ?? "LCD Parc";
    const token = creerTokenFacture({
      tenantId: input.tenantId,
      factureId: facture.id,
    });
    const lien = `${input.baseUrl.replace(/\/$/, "")}/facture/${encodeURIComponent(token)}`;

    const donnees = {
      numero: facture.numero,
      clientNom: facture.clientNom,
      montantTtcCentimes: facture.montantTtcCentimes,
      dateEmission: facture.dateEmission,
      echeance: facture.echeance,
      statut: facture.statut,
      lien,
      tenantNom: nomTenant,
    };
    const langue = facture.langue ?? "fr";
    const message = relance
      ? messageRelanceFacture(donnees, langue)
      : messageFacture(donnees, langue);

    await this.email.envoyer({
      ...message,
      to: destinataire,
      attachments: input.pieceJointe ? [input.pieceJointe] : undefined,
    });

    return { destinataire, lien };
  }
}
