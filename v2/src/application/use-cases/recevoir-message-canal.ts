import {
  appliquerOptout,
  cleRegroupement,
  messageEstOptout,
  type ConsentementsFil,
} from "@/domain/fil-voyageur";
import {
  statutMessageDepuisMeta,
  type MessageCanalEntrant,
  type StatutCanal,
} from "@/domain/message-canal";
import type { FilsVoyageurRepository } from "../ports/fils-voyageur-repository";
import type { MessagesCanalRepositoryPort } from "../ports/messages-canal-repository";

export interface ResultatReception {
  filId: string;
  messageId: string | null;
  deja: boolean;
}

/**
 * Reçoit un message WhatsApp entrant (spec 009, US5 / T111-T113).
 *
 * Le fil est retrouvé par téléphone, sinon créé : un inconnu qui écrit est un
 * nouveau fil, pas une erreur. Un message entrant vaut consentement WhatsApp
 * (la personne a initié la conversation), sauf refus explicite (« STOP »),
 * qui coupe le canal. L'idempotence vient de `(tenant, canal, external_id)` :
 * une redélivrance Meta ne crée ni second fil ni second message.
 */
export class RecevoirMessageCanal {
  constructor(
    private readonly fils: FilsVoyageurRepository,
    private readonly messages: MessagesCanalRepositoryPort,
  ) {}

  async recevoirWhatsApp(input: {
    tenantId: string;
    message: MessageCanalEntrant;
  }): Promise<ResultatReception> {
    const { tenantId, message } = input;
    const existant = await this.messages.trouverParExternalId(
      tenantId,
      "whatsapp",
      message.externalId,
    );
    if (existant) {
      return { filId: existant.filId, messageId: existant.id, deja: true };
    }

    const cle = cleRegroupement({ telephone: message.telephone });
    let fil = await this.fils.trouverParContact(tenantId, {
      telephone: message.telephone,
    });
    if (!fil) {
      fil = await this.fils.creer({
        tenantId,
        voyageurNom: message.nom?.trim() || message.telephone,
        voyageurTelephone: message.telephone,
        cleRegroupement: cle,
        consentements: { email: true, sms: false, whatsapp: true },
      });
    }

    const optout = messageEstOptout(message.contenu);
    const consentements: ConsentementsFil = optout
      ? appliquerOptout(fil.consentements, "whatsapp")
      : { ...fil.consentements, whatsapp: true };

    const enregistre = await this.messages.creer({
      tenantId,
      filId: fil.id,
      canal: "whatsapp",
      sens: "entrant",
      externalId: message.externalId,
      expediteur: message.telephone,
      destinataire: null,
      contenu: message.contenu,
      mediaId: message.media?.id ?? null,
      mediaType: message.media?.type ?? null,
      mediaMime: message.media?.mimeType ?? null,
      statut: "recu",
      recuLe: message.recuLe,
    });

    await this.fils.mettreAJour(tenantId, fil.id, {
      dernierMessageAt: message.recuLe,
      statut: "ouvert",
      consentements,
      ...(fil.voyageurTelephone
        ? {}
        : { voyageurTelephone: message.telephone }),
    });

    return { filId: fil.id, messageId: enregistre.id, deja: false };
  }

  /**
   * Applique un accusé de livraison/lecture Meta au message sortant
   * correspondant. La mise à jour est silencieuse si le message est inconnu
   * (autre tenant, message supprimé) : un statut n'est jamais une erreur.
   */
  async traiterStatut(input: {
    tenantId: string;
    statut: StatutCanal;
  }): Promise<boolean> {
    const statut = statutMessageDepuisMeta(input.statut.statut);
    const dansCanal = await this.messages.mettreAJourStatut(
      input.tenantId,
      input.statut.externalId,
      statut,
    );
    if (dansCanal) return true;

    const message = await this.fils.trouverMessageParExternalId(
      input.tenantId,
      "whatsapp",
      input.statut.externalId,
    );
    if (!message) return false;
    await this.fils.mettreAJourMessage(input.tenantId, message.id, { statut });
    return true;
  }
}
