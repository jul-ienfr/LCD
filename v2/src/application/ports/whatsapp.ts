export interface WhatsAppMessage {
  to: string;
  text: string;
}

export interface WhatsAppModele {
  /** Nom du modèle approuvé dans Meta Business. */
  nom: string;
  /** Code langue du modèle (fr, en…). */
  langue: string;
  /** Valeurs des variables du corps, dans l'ordre. */
  parametres?: readonly string[];
}

export interface WhatsAppEnvoi {
  externalId: string | null;
}

/**
 * Port d'envoi WhatsApp Business Cloud. L'adapter confiné vérifie le numéro et
 * n'expose jamais le jeton. Hors fenêtre de service de 24 h, WhatsApp exige un
 * modèle approuvé : `envoyerModele` porte ce cas, `envoyer` reste le texte
 * libre autorisé seulement dans la fenêtre.
 */
export interface WhatsAppSender {
  envoyer(message: WhatsAppMessage): Promise<WhatsAppEnvoi>;
  envoyerModele?(
    to: string,
    modele: WhatsAppModele,
  ): Promise<WhatsAppEnvoi>;
}
