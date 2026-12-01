/**
 * Briques de supervision critiques (spec 006, FR-012).
 *
 * La règle produit est simple et non négociable : en production, l'absence
 * d'une brique doit être **visible et alertante**, jamais silencieuse. Ce
 * test fixe la liste des briques et les cas limites (email éteint
 * explicitement, valeur vide, valeur « 0 »).
 */
import { describe, expect, it } from "vitest";
import { briquesSupervisionManquantes } from "@/lib/server/alertes-exploitation";

const complet = (): NodeJS.ProcessEnv => ({
  SENTRY_DSN: "https://cle@sentry.test/1",
  ALERTE_EMAIL: "exploitation@lcd.test",
  EMAIL_ENABLED: "true",
  BACKUP_ENCRYPTION_KEY: "k".repeat(44),
  CRON_SECRET: "c".repeat(64),
  HEALTH_TOKEN: "h".repeat(32),
});

describe("briques de supervision critiques (FR-012)", () => {
  it("ne signale rien quand toutes les briques sont là", () => {
    expect(briquesSupervisionManquantes(complet())).toEqual([]);
  });

  it("nomme chaque brique manquante", () => {
    for (const cle of [
      "SENTRY_DSN",
      "ALERTE_EMAIL",
      "BACKUP_ENCRYPTION_KEY",
      "CRON_SECRET",
      "HEALTH_TOKEN",
    ]) {
      const env = complet();
      delete env[cle];
      expect(briquesSupervisionManquantes(env)).toContain(cle);
    }
  });

  it("un email désactivé explicitement fait une alerte", () => {
    for (const valeur of ["false", "0", "FALSE"]) {
      expect(
        briquesSupervisionManquantes({ ...complet(), EMAIL_ENABLED: valeur }),
      ).toContain("EMAIL_ENABLED");
    }
  });

  it("un email non renseigné reste actif par défaut", () => {
    const env = complet();
    delete env.EMAIL_ENABLED;
    expect(briquesSupervisionManquantes(env)).toEqual([]);
    expect(briquesSupervisionManquantes({ ...complet(), EMAIL_ENABLED: "" })).toEqual(
      [],
    );
  });

  it("une valeur blanche ne vaut pas une configuration", () => {
    expect(
      briquesSupervisionManquantes({
        ...complet(),
        BACKUP_ENCRYPTION_KEY: "   ",
      }),
    ).toContain("BACKUP_ENCRYPTION_KEY");
  });
});
