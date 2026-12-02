import { describe, expect, it } from "vitest";
import { etatSecrets, type ConfigSecrets } from "@/domain/etats-secrets";

/**
 * États des secrets — les deux côtés de chaque indicateur (couverture 100 %,
 * FR-030). Complète `etats-secrets.test.ts` : chaque ternaire est exercé dans
 * ses deux branches (configuré / absent ou en alerte).
 */

function base(overrides: Partial<ConfigSecrets> = {}): ConfigSecrets {
  return {
    betterAuthSecret: "a".repeat(40),
    auth2faRequis: true,
    migrationUrlConfiguree: true,
    smtpUrl: "smtps://mail.lcd.test:465",
    emailActive: true,
    smsActive: false,
    brevoKeyConfiguree: false,
    stripeCleConfiguree: true,
    stripeWebhookConfigure: true,
    llmUrlConfiguree: true,
    llmCleConfiguree: true,
    s3Endpoint: "https://s3.lcd.test",
    s3CleConfiguree: true,
    cronSecretConfigure: true,
    sentryDsnConfigure: true,
    metricsTokenConfigure: true,
    boxRuntimeConfigure: true,
    superAdminEmails: "owner@lcd.test",
    backupEncryptionConfiguree: true,
    offsiteCibleConfiguree: true,
    ...overrides,
  };
}

function etat(items: ReturnType<typeof etatSecrets>, cle: string) {
  return items.find((item) => item.cle === cle)?.etat;
}

describe("états des secrets — tous configurés", () => {
  it("n'alerte sur rien quand tout est présent", () => {
    const items = etatSecrets(
      base({ boxRuntimeConfigure: true, smsActive: true, brevoKeyConfiguree: true }),
    );
    expect(etat(items, "BETTER_AUTH_SECRET")).toBe("configure");
    expect(etat(items, "MIGRATION_DATABASE_URL")).toBe("configure");
    expect(etat(items, "AUTH_2FA_REQUIRED")).toBe("configure");
    expect(etat(items, "SMTP_URL")).toBe("configure");
    expect(etat(items, "BREVO_API_KEY")).toBe("configure");
    expect(etat(items, "STRIPE_SECRET_KEY")).toBe("configure");
    expect(etat(items, "STRIPE_WEBHOOK_SECRET")).toBe("configure");
    expect(etat(items, "LLM_API_URL")).toBe("configure");
    expect(etat(items, "CRON_SECRET")).toBe("configure");
    expect(etat(items, "SENTRY_DSN")).toBe("configure");
    expect(etat(items, "METRICS_TOKEN")).toBe("configure");
    expect(etat(items, "BOX_RUNTIME_CONFIG")).toBe("configure");
    expect(etat(items, "SUPER_ADMIN_EMAILS")).toBe("configure");
  });
});

describe("états des secrets — tout absent", () => {
  it("marque absent ou en alerte chaque indicateur éteint", () => {
    const items = etatSecrets(
      base({
        auth2faRequis: false,
        migrationUrlConfiguree: false,
        smtpUrl: "smtp://127.0.0.1:1025",
        emailActive: false,
        smsActive: true,
        brevoKeyConfiguree: false,
        stripeCleConfiguree: false,
        stripeWebhookConfigure: false,
        llmUrlConfiguree: false,
        cronSecretConfigure: false,
        sentryDsnConfigure: false,
        metricsTokenConfigure: false,
        boxRuntimeConfigure: false,
        superAdminEmails: "   ",
      }),
    );
    expect(etat(items, "AUTH_2FA_REQUIRED")).toBe("alerte");
    expect(etat(items, "MIGRATION_DATABASE_URL")).toBe("absent");
    expect(etat(items, "SMTP_URL")).toBe("absent");
    expect(etat(items, "BREVO_API_KEY")).toBe("alerte");
    expect(etat(items, "STRIPE_SECRET_KEY")).toBe("absent");
    expect(etat(items, "STRIPE_WEBHOOK_SECRET")).toBe("absent");
    expect(etat(items, "LLM_API_URL")).toBe("absent");
    expect(etat(items, "CRON_SECRET")).toBe("absent");
    expect(etat(items, "SENTRY_DSN")).toBe("absent");
    expect(etat(items, "METRICS_TOKEN")).toBe("absent");
    expect(etat(items, "BOX_RUNTIME_CONFIG")).toBe("absent");
    expect(etat(items, "SUPER_ADMIN_EMAILS")).toBe("absent");
  });

  it("signale un SMTP local même quand l'e-mail est actif", () => {
    const items = etatSecrets(base({ smtpUrl: "smtp://localhost:1025" }));
    expect(etat(items, "SMTP_URL")).toBe("defaut_local");
  });

  it("signale un LLM sans clé et des SMS sans clé", () => {
    const items = etatSecrets(
      base({ llmUrlConfiguree: true, llmCleConfiguree: false, smsActive: true, brevoKeyConfiguree: false }),
    );
    expect(etat(items, "LLM_API_URL")).toBe("alerte");
    expect(etat(items, "BREVO_API_KEY")).toBe("alerte");
  });

  it("signale un secret Better Auth trop court (sous 32)", () => {
    const items = etatSecrets(base({ betterAuthSecret: "court" }));
    expect(etat(items, "BETTER_AUTH_SECRET")).toBe("alerte");
  });
});