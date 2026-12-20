import {
  compteParEtat,
  etatSecrets,
  INTERRUPTEURS_ENV,
  type EtatSecret,
} from "@/domain/etats-secrets";
import { env } from "@/lib/env";
import { requireSuperAdmin } from "@/lib/server/session";
import { langueRequete } from "@/lib/server/langue";
import { traductionsNavigation } from "@/lib/i18n-nav";
import { traductionsSecrets } from "@/lib/i18n-secrets";
import type { PageServerLoad } from "./$types";

export const load: PageServerLoad = async (event) => {
  requireSuperAdmin(event);
  const langue = langueRequete(event);
  const tNav = traductionsNavigation(langue);
  const t = traductionsSecrets(langue);

  // FR-013 : chaque interrupteur du schéma env est lu ici, sans exposer la
  // valeur brute — seulement vrai/faux.
  const interrupteurs = Object.fromEntries(
    INTERRUPTEURS_ENV.map((interrupteur) => [
      interrupteur.cle,
      Boolean(env[interrupteur.cle as keyof typeof env]),
    ]),
  );

  const items = etatSecrets({
    betterAuthSecret: env.BETTER_AUTH_SECRET,
    auth2faRequis: env.AUTH_2FA_REQUIRED,
    migrationUrlConfiguree: Boolean(env.MIGRATION_DATABASE_URL),
    smtpUrl: env.SMTP_URL,
    emailActive: env.EMAIL_ENABLED,
    smsActive: env.SMS_ENABLED,
    brevoKeyConfiguree: Boolean(env.BREVO_API_KEY),
    stripeCleConfiguree: Boolean(env.STRIPE_SECRET_KEY),
    stripeWebhookConfigure: Boolean(env.STRIPE_WEBHOOK_SECRET),
    llmUrlConfiguree: Boolean(env.LLM_API_URL),
    llmCleConfiguree: Boolean(env.LLM_API_KEY),
    s3Endpoint: env.S3_ENDPOINT,
    s3CleConfiguree: Boolean(env.S3_ACCESS_KEY_ID?.trim()),
    stockageBackend: env.STOCKAGE_BACKEND,
    cronSecretConfigure: Boolean(env.CRON_SECRET),
    sentryDsnConfigure: Boolean(env.SENTRY_DSN),
    metricsTokenConfigure: Boolean(env.METRICS_TOKEN),
    boxRuntimeConfigure: Boolean(env.BOX_RUNTIME_CONFIG),
    superAdminEmails: env.SUPER_ADMIN_EMAILS,
    interrupteurs,
    backupEncryptionConfiguree: Boolean(env.BACKUP_ENCRYPTION_KEY?.trim()),
    offsiteCibleConfiguree: Boolean(env.OFFSITE_CIBLE?.trim()),
  });
  const compte = compteParEtat(items);

  return {
    tNav,
    t,
    langue,
    items: items.map((item) => ({
      ...item,
      libelle: t.statuts[item.etat],
    })),
    compte: (Object.keys(compte) as EtatSecret[]).map((etat) => ({
      etat,
      libelle: t.statuts[etat],
      nombre: compte[etat],
    })),
    alerteProduction: env.NODE_ENV === "production" && compte.alerte > 0,
    nombreAlertes: compte.alerte,
  };
};
