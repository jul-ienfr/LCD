/**
 * État des secrets et connecteurs, sans jamais exposer une valeur.
 * Le domaine reçoit des valeurs opérationnelles et n'en retourne que
 * l'état : configuré, absent, défaut local ou alerte d'exploitation.
 */

export interface ConfigSecrets {
  betterAuthSecret: string;
  auth2faRequis: boolean;
  migrationUrlConfiguree: boolean;
  smtpUrl: string;
  emailActive: boolean;
  smsActive: boolean;
  brevoKeyConfiguree: boolean;
  stripeCleConfiguree: boolean;
  stripeWebhookConfigure: boolean;
  llmUrlConfiguree: boolean;
  llmCleConfiguree: boolean;
  s3Endpoint: string;
  s3CleConfiguree: boolean;
  /**
   * Backend de stockage effectivement sélectionné (`local` ou `s3`).
   * Absent = `local`, le défaut historique.
   */
  stockageBackend?: "local" | "s3";
  cronSecretConfigure: boolean;
  /** Ancien champ dédié : désormais couvert par `interrupteurs`. */
  relanceAutoActivee?: boolean;
  sentryDsnConfigure: boolean;
  metricsTokenConfigure: boolean;
  boxRuntimeConfigure: boolean;
  superAdminEmails: string;
  /**
   * Interrupteurs d'environnement (`*_ENABLED`) et leur état (FR-013).
   * Absent = interrupteur non fourni à l'appelant, donc éteint.
   */
  interrupteurs?: Record<string, boolean>;
  /** Sauvegarde chiffrée (FR-006/FR-012) : clé de chiffrement présente. */
  backupEncryptionConfiguree?: boolean;
  /** Copie hors-site de la sauvegarde (FR-006, T-13) : cible renseignée. */
  offsiteCibleConfiguree?: boolean;
}

export type EtatSecret =
  | "configure"
  | "absent"
  | "defaut_local"
  | "alerte";

export interface ItemSecret {
  cle: string;
  etat: EtatSecret;
  note: string;
}

const DEFAUT_BETTER_AUTH = "dev-only-change-me-please-32chars-min";

export function etatSecrets(config: ConfigSecrets): ItemSecret[] {
  const items: ItemSecret[] = [];

  const secret = config.betterAuthSecret;
  if (secret === DEFAUT_BETTER_AUTH || secret.startsWith("dev-only")) {
    items.push({
      cle: "BETTER_AUTH_SECRET",
      etat: "alerte",
      note: "Secret de développement : à regénérer (≥ 32 caractères) avant toute exposition publique.",
    });
  } else if (secret.length < 32) {
    items.push({
      cle: "BETTER_AUTH_SECRET",
      etat: "alerte",
      note: `Secret trop court (${secret.length} caractères, 32 requis).`,
    });
  } else {
    items.push({
      cle: "BETTER_AUTH_SECRET",
      etat: "configure",
      note: `${secret.length} caractères.`,
    });
  }

  items.push({
    cle: "MIGRATION_DATABASE_URL",
    etat: config.migrationUrlConfiguree ? "configure" : "absent",
    note: config.migrationUrlConfiguree
      ? "Connexion owner réservée aux migrations et à la supervision."
      : "Migrations et supervision cross-tenant indisponibles.",
  });

  if (!config.auth2faRequis) {
    items.push({
      cle: "AUTH_2FA_REQUIRED",
      // `auth2faRequis` est faux dans cette branche : l'état est une alerte.
      etat: "alerte",
      note: "2FA facultative : à activer (true) en production.",
    });
  } else {
    items.push({
      cle: "AUTH_2FA_REQUIRED",
      etat: "configure",
      note: "TOTP imposé aux rôles staff.",
    });
  }

  const smtpLocal = config.smtpUrl.includes("127.0.0.1") ||
    config.smtpUrl.includes("localhost");
  items.push({
    cle: "SMTP_URL",
    etat: !config.emailActive
      ? "absent"
      : smtpLocal
        ? "defaut_local"
        : "configure",
    note: !config.emailActive
      ? "Emails coupés."
      : smtpLocal
        ? "Serveur local (Mailpit) : à remplacer par un relais distant en prod."
        : "Relais SMTP distant configuré.",
  });

  items.push({
    cle: "BREVO_API_KEY",
    etat: !config.smsActive
      ? "absent"
      : config.brevoKeyConfiguree
        ? "configure"
        : "alerte",
    note: !config.smsActive
      ? "SMS désactivés."
      : config.brevoKeyConfiguree
        ? "SMS Brevo activés."
        : "SMS activés sans clé Brevo : l'envoi échouera.",
  });

  items.push({
    cle: "STRIPE_SECRET_KEY",
    etat: config.stripeCleConfiguree ? "configure" : "absent",
    note: config.stripeCleConfiguree
      ? "Paiements Stripe utilisables."
      : "Paiements en ligne inactifs.",
  });
  items.push({
    cle: "STRIPE_WEBHOOK_SECRET",
    etat: config.stripeWebhookConfigure ? "configure" : "absent",
    note: config.stripeWebhookConfigure
      ? "Webhook vérifié par signature."
      : "Webhook Stripe non vérifiable.",
  });

  items.push({
    cle: "LLM_API_URL",
    etat: config.llmUrlConfiguree
      ? config.llmCleConfiguree
        ? "configure"
        : "alerte"
      : "absent",
    note: config.llmUrlConfiguree
      ? config.llmCleConfiguree
        ? "Assistant distant actif (repli local garanti)."
        : "Endpoint LLM sans clé : vérifier la configuration."
      : "Assistant en mode local.",
  });

  const backendStockage = config.stockageBackend ?? "local";
  const endpointLocal =
    config.s3Endpoint.includes("127.0.0.1") ||
    config.s3Endpoint.includes("localhost");
  items.push({
    cle: "STOCKAGE_BACKEND",
    etat:
      backendStockage === "local"
        ? "defaut_local"
        : config.s3CleConfiguree
          ? endpointLocal
            ? "defaut_local"
            : "configure"
          : "alerte",
    note:
      backendStockage === "local"
        ? "Volume local : fichiers conservés sur le serveur (sauvegarde hors-site requise)."
        : !config.s3CleConfiguree
          ? "Backend S3 sans identifiants : les écritures de fichiers échoueront."
          : endpointLocal
            ? "Bucket local : à basculer vers un S3 distant en prod."
            : "Bucket distant configuré.",
  });
  items.push({
    cle: "S3_ENDPOINT",
    etat:
      backendStockage !== "s3"
        ? "absent"
        : !config.s3CleConfiguree
          ? "alerte"
          : endpointLocal
            ? "defaut_local"
            : "configure",
    note:
      backendStockage !== "s3"
        ? "Backend local actif : le seau S3 n'est pas utilisé."
        : !config.s3CleConfiguree
          ? "Identifiants S3 absents."
          : endpointLocal
            ? "Bucket local : à basculer vers un S3 distant en prod."
            : "Bucket distant configuré.",
  });

  items.push({
    cle: "CRON_SECRET",
    etat: config.cronSecretConfigure ? "configure" : "absent",
    note: config.cronSecretConfigure
      ? "Tâches planifiées authentifiées."
      : "Crons HTTP non authentifiés.",
  });
  items.push({
    cle: "SENTRY_DSN",
    etat: config.sentryDsnConfigure ? "configure" : "absent",
    note: config.sentryDsnConfigure
      ? "Erreurs remontées à Sentry."
      : "Aucun reporting d'erreurs distant.",
  });
  items.push({
    cle: "METRICS_TOKEN",
    etat: config.metricsTokenConfigure ? "configure" : "absent",
    note: config.metricsTokenConfigure
      ? "Scrape Prometheus authentifié par jeton."
      : "Métriques exposées sans jeton (endpoint public).",
  });
  items.push({
    cle: "BOX_RUNTIME_CONFIG",
    etat: config.boxRuntimeConfigure ? "configure" : "absent",
    note: config.boxRuntimeConfigure
      ? "Connecteurs box configurés."
      : "Pile logicielle seule.",
  });
  items.push({
    cle: "SUPER_ADMIN_EMAILS",
    etat: config.superAdminEmails.trim() ? "configure" : "absent",
    note: config.superAdminEmails.trim()
      ? "Allowlist d'exploitation active."
      : "Seul le rôle `super_admin` ouvre la supervision.",
  });

  items.push({
    cle: "BACKUP_ENCRYPTION_KEY",
    etat: config.backupEncryptionConfiguree ? "configure" : "alerte",
    note: config.backupEncryptionConfiguree
      ? "Sauvegarde chiffrée avant copie hors du serveur."
      : "Sauvegarde non chiffrée : à renseigner avant la mise en production.",
  });

  items.push({
    cle: "OFFSITE_CIBLE",
    etat: config.offsiteCibleConfiguree ? "configure" : "absent",
    note: config.offsiteCibleConfiguree
      ? "Copie hors-site automatique active."
      : "Copie hors-site inactive : la sauvegarde reste sur le serveur.",
  });

  items.push(...etatInterrupteurs(config.interrupteurs ?? {}));

  return items;
}

/**
 * Interrupteurs d'environnement exposés à l'exploitation (FR-013).
 *
 * Chaque interrupteur du schéma env est listé ici avec son libellé et son
 * défaut : un interrupteur allumé est « configuré », un interrupteur éteint
 * est « absent » (il désactive une fonction, ce n'est pas une panne). La liste
 * est verrouillée par un test qui relit `src/lib/env.ts` : ajouter un
 * interrupteur sans le déclarer ici fait échouer la CI.
 */
export const INTERRUPTEURS_ENV: ReadonlyArray<{
  cle: string;
  libelle: string;
  defautActif: boolean;
}> = [
  {
    cle: "EMAIL_ENABLED",
    libelle: "Emails transactionnels",
    defautActif: true,
  },
  { cle: "SMS_ENABLED", libelle: "SMS transactionnels", defautActif: false },
  { cle: "WHATSAPP_ENABLED", libelle: "WhatsApp Business", defautActif: false },
  { cle: "TRADUCTION_ENABLED", libelle: "Traduction des fils", defautActif: false },
  {
    cle: "VERIF_TACHES_ENABLED",
    libelle: "Contrôle d'absence des tâches",
    defautActif: true,
  },
  {
    cle: "JOURNAUX_PERSISTANCE_ENABLED",
    libelle: "Persistance des journaux applicatifs",
    defautActif: true,
  },
  {
    cle: "ICS_SCHEDULER_ENABLED",
    libelle: "Planificateur ICS interne",
    defautActif: false,
  },
  {
    cle: "FOURNISSEUR_SYNC_ENABLED",
    libelle: "Planificateur fournisseurs interne",
    defautActif: false,
  },
  { cle: "RELANCE_AUTO_ENABLED", libelle: "Relances automatiques", defautActif: false },
  { cle: "ENQUIRY_ENABLED", libelle: "Formulaire de demande de séjour", defautActif: false },
  {
    cle: "MESSAGES_AUTO_ENABLED",
    libelle: "Messages de séjour automatiques",
    defautActif: false,
  },
  {
    cle: "PRICING_IMPORT_ENABLED",
    libelle: "Import des recommandations de prix",
    defautActif: false,
  },
];

export function etatInterrupteurs(
  valeurs: Record<string, boolean>,
): ItemSecret[] {
  return INTERRUPTEURS_ENV.map((interrupteur) => {
    const actif = valeurs[interrupteur.cle] ?? interrupteur.defautActif;
    return {
      cle: interrupteur.cle,
      etat: actif ? "configure" : "absent",
      note: `${interrupteur.libelle} : ${actif ? "activé" : "désactivé"}.`,
    };
  });
}

export function compteParEtat(items: ItemSecret[]): Record<EtatSecret, number> {
  const compte: Record<EtatSecret, number> = {
    configure: 0,
    absent: 0,
    defaut_local: 0,
    alerte: 0,
  };
  for (const item of items) compte[item.etat] += 1;
  return compte;
}
