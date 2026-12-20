import { sendNotification, setVapidDetails } from "web-push";
import type { NotificationPush } from "@/domain/push-notification";
import { env } from "@/lib/env";

export interface AbonnementPush {
  endpoint: string;
  keys: { p256dh: string; auth: string };
}

export type ResultatEnvoiPush = "envoye" | "expire";

export interface EnvoyeurPush {
  publicKey: string;
  envoyer(
    abonnement: AbonnementPush,
    notification: NotificationPush,
  ): Promise<ResultatEnvoiPush>;
}

/** Le push n'est proposé que si les deux clés VAPID sont configurées. */
export function pushDisponible(): boolean {
  return Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);
}

let configure = false;

/**
 * Adaptateur web-push. Un abonnement expiré (404/410) est signalé, pas levé :
 * le cron le supprime et continue avec les autres appareils.
 */
export function creerEnvoyeurPush(): EnvoyeurPush | null {
  if (!pushDisponible()) return null;
  if (!configure) {
    setVapidDetails(
      env.VAPID_SUBJECT ?? "mailto:admin@example.org",
      env.VAPID_PUBLIC_KEY!,
      env.VAPID_PRIVATE_KEY!,
    );
    configure = true;
  }

  return {
    publicKey: env.VAPID_PUBLIC_KEY!,
    async envoyer(abonnement, notification) {
      try {
        await sendNotification(abonnement, JSON.stringify(notification));
        return "envoye";
      } catch (error) {
        const statut = (error as { statusCode?: number }).statusCode;
        if (statut === 404 || statut === 410) return "expire";
        throw error;
      }
    },
  };
}
