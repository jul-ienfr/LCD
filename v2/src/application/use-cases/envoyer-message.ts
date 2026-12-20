import { ErreurMetier } from "@/domain/erreurs";
import {
  canalValide,
  consentementAutorise,
  type CanalFil,
  type FilVoyageur,
} from "@/domain/fil-voyageur";
import { texteLibreAutorise } from "@/domain/message-canal";
import type { CanalMessagePort } from "../ports/canal-message-port";
import type { WhatsAppModele } from "../ports/whatsapp";
import type {
  FilsVoyageurRepository,
  MessageFil,
} from "../ports/fils-voyageur-repository";
import type { MessagesCanalRepositoryPort } from "../ports/messages-canal-repository";

/** Canaux qu'un envoi direct depuis l'inbox peut emprunter. */
export const CANAUX_ENVOI_DIRECT: readonly CanalFil[] = ["email", "sms", "whatsapp"];

export const CONTENU_FIL_MIN = 10;
export const CONTENU_FIL_MAX = 4000;

export interface EnvoyerMessageFilInput {
  tenantId: string;
  filId: string;
  ref: string;
  canal: string;
  contenu: string;
  sujet?: string | null;
  expediteur?: string | null;
  /** WhatsApp hors fenêtre : modèle approuvé à envoyer. */
  modele?: WhatsAppModele | null;
}

export interface ResultatEnvoi {
  message: MessageFil;
  dejaEnvoye: boolean;
}

export function refEnvoiValide(ref: string): boolean {
  return /^[A-Za-z0-9-]{4,64}$/.test(ref);
}

export function destinataireDuCanal(
  fil: FilVoyageur,
  canal: CanalFil,
): string | null {
  if (canal === "email") return fil.voyageurEmail;
  if (canal === "sms" || canal === "whatsapp") return fil.voyageurTelephone;
  return null;
}

/**
 * Envoie un message dans le fil d'un voyageur : contrôle le consentement du
 * canal, choisit le destinataire, puis délègue l'envoi au connecteur.
 * Le rejeu avec la même `ref` ne renvoie pas le message une seconde fois.
 */
export class EnvoyerMessageFil {
  constructor(
    private readonly fils: FilsVoyageurRepository,
    private readonly canal: CanalMessagePort,
    /**
     * Messages entrants des canaux : base de la fenêtre WhatsApp de 24 h.
     * Absent (tests historiques), la fenêtre n'est pas contrôlée.
     */
    private readonly messagesCanal?: MessagesCanalRepositoryPort | null,
    private readonly maintenant: () => Date = () => new Date(),
  ) {}

  /**
   * WhatsApp n'autorise le texte libre que 24 h après le dernier message du
   * voyageur. Passé ce délai, seul un modèle approuvé peut partir : on refuse
   * explicitement plutôt que de laisser Meta rejeter l'envoi.
   */
  private async modeleRequis(
    tenantId: string,
    filId: string,
    canal: CanalFil,
    modele: WhatsAppModele | null | undefined,
  ): Promise<WhatsAppModele | null> {
    if (canal !== "whatsapp") return null;
    if (!this.messagesCanal) return modele ?? null;
    if (modele) return modele;
    const dernier = await this.messagesCanal.dernierEntrantLe(
      tenantId,
      filId,
      "whatsapp",
    );
    if (texteLibreAutorise("whatsapp", dernier, this.maintenant())) {
      return null;
    }
    throw new ErreurMetier(
      "MODELE_REQUIS",
      "La fenêtre WhatsApp de 24 h est fermée : choisissez un modèle approuvé pour répondre.",
    );
  }

  async executer(input: EnvoyerMessageFilInput): Promise<ResultatEnvoi> {
    if (!refEnvoiValide(input.ref)) {
      throw new ErreurMetier("MESSAGE_INVALIDE", "La référence est invalide.");
    }
    if (!canalValide(input.canal)) {
      throw new ErreurMetier("MESSAGE_INVALIDE", "Canal inconnu.");
    }
    const canal = input.canal;
    if (!CANAUX_ENVOI_DIRECT.includes(canal)) {
      throw new ErreurMetier(
        "MESSAGE_INVALIDE",
        "Ce canal ne peut pas être envoyé depuis l'inbox.",
      );
    }
    const contenu = input.contenu.trim();
    if (contenu.length < CONTENU_FIL_MIN || contenu.length > CONTENU_FIL_MAX) {
      throw new ErreurMetier(
        "MESSAGE_INVALIDE",
        `Le message doit contenir ${CONTENU_FIL_MIN} à ${CONTENU_FIL_MAX} caractères.`,
      );
    }

    const fil = await this.fils.trouverParId(input.tenantId, input.filId);
    if (!fil) {
      throw new ErreurMetier("MESSAGE_INVALIDE", "Le fil voyageur est introuvable.");
    }
    if (!consentementAutorise(fil.consentements, canal)) {
      throw new ErreurMetier(
        "CONSENTEMENT_REQUIS",
        "Le voyageur n'a pas consenti à ce canal (opt-out).",
      );
    }
    const destinataire = destinataireDuCanal(fil, canal);
    if (!destinataire) {
      throw new ErreurMetier(
        "MESSAGE_INVALIDE",
        canal === "email"
          ? "Le fil n'a pas d'adresse email."
          : "Le fil n'a pas de numéro de téléphone.",
      );
    }

    const existant = await this.fils.trouverMessageParRef(
      input.tenantId,
      input.ref,
    );
    if (existant) return { message: existant, dejaEnvoye: true };

    const modele = await this.modeleRequis(
      input.tenantId,
      fil.id,
      canal,
      input.modele,
    );
    const envoi = await this.canal.envoyer({
      canal: canal as "email" | "sms" | "whatsapp",
      destinataire,
      sujet: input.sujet ?? null,
      contenu,
      ref: input.ref,
      expediteur: input.expediteur ?? null,
      modele,
    });

    const message = await this.fils.creerMessage({
      tenantId: input.tenantId,
      filId: fil.id,
      ref: input.ref,
      canal,
      sens: "sortant",
      contenu,
      destinataire,
      expediteur: input.expediteur ?? null,
      externalId: envoi.externalId,
      statut: envoi.statut,
      envoyeAt: new Date(),
    });

    await this.fils.mettreAJour(input.tenantId, fil.id, {
      dernierMessageAt: message.createdAt,
      statut: "en_attente",
    });

    return { message, dejaEnvoye: false };
  }

  /**
   * Valide un brouillon déjà présent dans le fil : le brouillon est envoyé
   * tel quel (jamais réécrit) puis marqué envoyé. Aucun envoi n'a lieu sans
   * ce passage par l'inbox : c'est la règle produit des automatisations.
   */
  async envoyerBrouillon(input: {
    tenantId: string;
    filId: string;
    messageId: string;
    expediteur?: string | null;
    modele?: WhatsAppModele | null;
  }): Promise<ResultatEnvoi> {
    const message = await this.fils.trouverMessageParId(
      input.tenantId,
      input.messageId,
    );
    if (!message || message.filId !== input.filId) {
      throw new ErreurMetier("MESSAGE_INVALIDE", "Brouillon introuvable.");
    }
    if (message.sens !== "sortant" || message.statut !== "brouillon") {
      return { message, dejaEnvoye: true };
    }

    const fil = await this.fils.trouverParId(input.tenantId, input.filId);
    if (!fil) {
      throw new ErreurMetier("MESSAGE_INVALIDE", "Le fil voyageur est introuvable.");
    }
    const canal = message.canal;
    if (!CANAUX_ENVOI_DIRECT.includes(canal)) {
      throw new ErreurMetier(
        "MESSAGE_INVALIDE",
        "Ce canal ne peut pas être envoyé depuis l'inbox.",
      );
    }
    if (!consentementAutorise(fil.consentements, canal)) {
      throw new ErreurMetier(
        "CONSENTEMENT_REQUIS",
        "Le voyageur n'a pas consenti à ce canal (opt-out).",
      );
    }
    const destinataire =
      message.destinataire ?? destinataireDuCanal(fil, canal);
    if (!destinataire) {
      throw new ErreurMetier(
        "MESSAGE_INVALIDE",
        canal === "email"
          ? "Le fil n'a pas d'adresse email."
          : "Le fil n'a pas de numéro de téléphone.",
      );
    }

    const modele = await this.modeleRequis(
      input.tenantId,
      fil.id,
      canal,
      input.modele,
    );
    const envoi = await this.canal.envoyer({
      canal: canal as "email" | "sms" | "whatsapp",
      destinataire,
      sujet: null,
      contenu: message.contenu,
      ref: message.ref,
      expediteur: input.expediteur ?? null,
      modele,
    });

    const maj = await this.fils.mettreAJourMessage(
      input.tenantId,
      message.id,
      {
        statut: envoi.statut,
        envoyeAt: new Date(),
        externalId: envoi.externalId,
      },
    );

    await this.fils.mettreAJour(input.tenantId, fil.id, {
      dernierMessageAt: new Date(),
      statut: "en_attente",
    });

    return { message: maj ?? message, dejaEnvoye: false };
  }
}
