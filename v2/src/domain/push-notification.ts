/**
 * Notifications push web (spec 009, US10). Domaine pur : résumé, texte et
 * validation d'abonnement. L'envoi réel reste dans l'adaptateur web-push.
 */

export interface ResumeJournee {
  messagesNonLus: number;
  arrivees: number;
  departs: number;
}

export interface NotificationPush {
  titre: string;
  corps: string;
  url: string;
}

function pluriel(nombre: number, singulier: string, pluriel: string): string {
  return `${nombre} ${nombre > 1 ? pluriel : singulier}`;
}

/**
 * Construit la notification quotidienne. Retourne null quand il n'y a rien à
 * dire : pas de push vide, pas de bruit.
 */
export function construireNotificationJournee(
  resume: ResumeJournee,
): NotificationPush | null {
  const messages = Math.max(0, Math.round(resume.messagesNonLus));
  const arrivees = Math.max(0, Math.round(resume.arrivees));
  const departs = Math.max(0, Math.round(resume.departs));
  if (messages === 0 && arrivees === 0 && departs === 0) return null;

  const morceaux: string[] = [];
  if (messages > 0) morceaux.push(pluriel(messages, "message non lu", "messages non lus"));
  if (arrivees > 0) morceaux.push(pluriel(arrivees, "arrivée aujourd'hui", "arrivées aujourd'hui"));
  if (departs > 0) morceaux.push(pluriel(departs, "départ aujourd'hui", "départs aujourd'hui"));

  return {
    titre: "LCD Parc",
    corps: morceaux.join(" · "),
    url: "/hote",
  };
}

/** Un abonnement push doit porter un endpoint https et deux clés non vides. */
export function abonnementPushValide(abonnement: {
  endpoint?: unknown;
  p256dh?: unknown;
  auth?: unknown;
}): abonnement is { endpoint: string; p256dh: string; auth: string } {
  if (typeof abonnement.endpoint !== "string") return false;
  try {
    const url = new URL(abonnement.endpoint);
    if (url.protocol !== "https:") return false;
  } catch {
    return false;
  }
  return (
    typeof abonnement.p256dh === "string" &&
    abonnement.p256dh.length >= 20 &&
    typeof abonnement.auth === "string" &&
    abonnement.auth.length >= 8
  );
}
