import { creerEmailSmtp } from "@/infrastructure/adapters/email-smtp";

function echapper(texte: string): string {
  return texte.replace(/[<>&"]/g, (caractere) => {
    switch (caractere) {
      case "<":
        return "&lt;";
      case ">":
        return "&gt;";
      case "&":
        return "&amp;";
      default:
        return "&quot;";
    }
  });
}

/**
 * FR-054 — envoi du lien de connexion à usage unique.
 *
 * Le lien est produit par Better Auth et pointe vers son point de vérification.
 * Aucun mot de passe n'est transmis ; le lien expire après 15 minutes.
 */
export async function envoyerLienMagique({
  email,
  url,
}: {
  email: string;
  url: string;
}): Promise<void> {
  await creerEmailSmtp().envoyer({
    to: email,
    subject: "Votre lien de connexion LCD",
    text: [
      "Bonjour,",
      "",
      "Pour vous connecter à LCD sans mot de passe, ouvrez ce lien (valable 15 minutes) :",
      url,
      "",
      "Ce lien ne peut servir qu'une fois. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.",
    ].join("\n"),
    html: [
      "<p>Bonjour,</p>",
      "<p>Pour vous connecter à LCD sans mot de passe, ouvrez ce lien (valable 15 minutes) :</p>",
      `<p><a href="${echapper(url)}">Me connecter à LCD</a></p>`,
      "<p>Ce lien ne peut servir qu'une fois. Si vous n'êtes pas à l'origine de cette demande, ignorez cet e-mail.</p>",
    ].join(""),
  });
}
