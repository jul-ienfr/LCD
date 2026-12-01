import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  compteParEtat,
  etatSecrets,
  INTERRUPTEURS_ENV,
  type ConfigSecrets,
} from "@/domain/etats-secrets";

function config(overrides: Partial<ConfigSecrets> = {}): ConfigSecrets {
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
    boxRuntimeConfigure: false,
    superAdminEmails: "owner@lcd.test",
    backupEncryptionConfiguree: true,
    offsiteCibleConfiguree: true,
    ...overrides,
  };
}

function etatDe(items: ReturnType<typeof etatSecrets>, cle: string) {
  return items.find((item) => item.cle === cle)?.etat;
}

describe("état des secrets", () => {
  it("signale un secret Better Auth de développement ou trop court", () => {
    const defaut = etatSecrets(
      config({ betterAuthSecret: "dev-only-change-me-please-32chars-min" }),
    );
    expect(etatDe(defaut, "BETTER_AUTH_SECRET")).toBe("alerte");

    const court = etatSecrets(config({ betterAuthSecret: "court" }));
    expect(etatDe(court, "BETTER_AUTH_SECRET")).toBe("alerte");

    const bon = etatSecrets(config());
    expect(etatDe(bon, "BETTER_AUTH_SECRET")).toBe("configure");
  });

  it("alerte sur la 2FA coupée et les SMS sans clé", () => {
    const items = etatSecrets(
      config({ auth2faRequis: false, smsActive: true }),
    );
    expect(etatDe(items, "AUTH_2FA_REQUIRED")).toBe("alerte");
    expect(etatDe(items, "BREVO_API_KEY")).toBe("alerte");
  });

  it("distingue les défauts locaux SMTP et S3", () => {
    const items = etatSecrets(
      config({
        smtpUrl: "smtp://127.0.0.1:1025",
        stockageBackend: "s3",
        s3Endpoint: "http://localhost:9000",
      }),
    );
    expect(etatDe(items, "SMTP_URL")).toBe("defaut_local");
    expect(etatDe(items, "S3_ENDPOINT")).toBe("defaut_local");
    expect(etatDe(items, "STOCKAGE_BACKEND")).toBe("defaut_local");
  });

  it("nomme le backend de stockage réellement sélectionné", () => {
    // Défaut historique : volume local, le seau S3 n'est pas utilisé.
    const local = etatSecrets(config());
    expect(etatDe(local, "STOCKAGE_BACKEND")).toBe("defaut_local");
    expect(etatDe(local, "S3_ENDPOINT")).toBe("absent");

    // S3 distant complet : configuré, jamais « alerte ».
    const distant = etatSecrets(
      config({ stockageBackend: "s3", s3Endpoint: "https://s3.fr-par.scw.cloud" }),
    );
    expect(etatDe(distant, "STOCKAGE_BACKEND")).toBe("configure");
    expect(etatDe(distant, "S3_ENDPOINT")).toBe("configure");

    // S3 sélectionné sans identifiants : l'écriture échouerait, donc alerte.
    const sansCle = etatSecrets(
      config({
        stockageBackend: "s3",
        s3Endpoint: "https://s3.fr-par.scw.cloud",
        s3CleConfiguree: false,
      }),
    );
    expect(etatDe(sansCle, "STOCKAGE_BACKEND")).toBe("alerte");
    expect(etatDe(sansCle, "S3_ENDPOINT")).toBe("alerte");
  });

  it("ne divulgue jamais les valeurs et compte les états", () => {
    const items = etatSecrets(config({ migrationUrlConfiguree: false }));
    expect(JSON.stringify(items)).not.toContain("a".repeat(40));
    expect(JSON.stringify(items)).not.toContain("owner@lcd.test");
    const compte = compteParEtat(items);
    expect(compte.alerte).toBe(0);
    expect(compte.absent).toBeGreaterThan(0);
    expect(Object.values(compte).reduce((a, b) => a + b, 0)).toBe(items.length);
  });

  it("alerte quand la sauvegarde n'est pas chiffrée (FR-006/FR-012)", () => {
    const items = etatSecrets(config({ backupEncryptionConfiguree: false }));
    expect(etatDe(items, "BACKUP_ENCRYPTION_KEY")).toBe("alerte");
  });

  it("rend visible la copie hors-site absente sans alerter (FR-006)", () => {
    const items = etatSecrets(config({ offsiteCibleConfiguree: false }));
    expect(etatDe(items, "OFFSITE_CIBLE")).toBe("absent");
  });

  it("déclare chaque interrupteur du schéma env (FR-013)", () => {
    const source = readFileSync(join(process.cwd(), "src", "lib", "env.ts"), "utf8");
    const dansSchema = [...source.matchAll(/^ {2}([A-Z0-9_]*_ENABLED):/gm)].map(
      (m) => m[1]!,
    );
    expect(dansSchema.length).toBeGreaterThan(0);
    const declares = new Set(INTERRUPTEURS_ENV.map((i) => i.cle));
    const oublies = dansSchema.filter((cle) => !declares.has(cle));
    expect(oublies, "interrupteurs absents de /secrets").toEqual([]);
    // Et inversement : pas d'interrupteur affiché qui n'existe pas dans env.
    const fantomes = [...declares].filter((cle) => !dansSchema.includes(cle));
    expect(fantomes, "interrupteurs affichés mais inconnus").toEqual([]);
  });

  it("affiche chaque interrupteur dans un état non ambigu", () => {
    const items = etatSecrets(
      config({ interrupteurs: { SMS_ENABLED: true, EMAIL_ENABLED: true } }),
    );
    expect(etatDe(items, "SMS_ENABLED")).toBe("configure");
    expect(etatDe(items, "EMAIL_ENABLED")).toBe("configure");
    // Un interrupteur éteint est un état normal, jamais une alerte.
    expect(etatDe(items, "WHATSAPP_ENABLED")).toBe("absent");
    for (const interrupteur of INTERRUPTEURS_ENV) {
      expect(etatDe(items, interrupteur.cle)).not.toBe("alerte");
    }
  });
});
