/**
 * Garde-fous statiques des migrations 0150 et 0151 (spec 011, US4).
 * L'application réelle sur Postgres est vérifiée par `npm run db:test-migrations`.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const enregistrement = readFileSync(
  new URL("../../drizzle/0150_enregistrement_logement.sql", import.meta.url),
  "utf8",
);
const electronique = readFileSync(
  new URL("../../drizzle/0151_facturation_electronique.sql", import.meta.url),
  "utf8",
);

describe("migration 0150 : enregistrement STR par logement", () => {
  it("ajoute les deux colonnes de façon idempotente avec contrôle de longueur", () => {
    expect(enregistrement).toContain(
      'ADD COLUMN IF NOT EXISTS "numero_enregistrement" text',
    );
    expect(enregistrement).toContain(
      'ADD COLUMN IF NOT EXISTS "enregistrement_obligatoire" boolean NOT NULL DEFAULT false',
    );
    expect(enregistrement).toContain("logements_numero_enregistrement_longueur");
    expect(enregistrement).toContain('char_length("numero_enregistrement") <= 64');
  });

  it("ne changes pas la RLS existante de logements", () => {
    expect(enregistrement).not.toContain("CREATE TABLE");
    expect(enregistrement).not.toContain("CREATE POLICY");
  });
});

describe("migration 0151 : facturation électronique intégrée", () => {
  it("ajoute le cycle électronique et le fichier stocké aux factures", () => {
    expect(electronique).toContain(
      'ADD COLUMN IF NOT EXISTS "statut_electronique" text NOT NULL DEFAULT \'non_emise\'',
    );
    expect(electronique).toContain('ADD COLUMN IF NOT EXISTS "format_electronique" text');
    expect(electronique).toContain('ADD COLUMN IF NOT EXISTS "fichier_electronique" text');
    expect(electronique).toContain('ADD COLUMN IF NOT EXISTS "electronique_tentatives" integer');
    expect(electronique).toContain("factures_statut_electronique_valide");
    expect(electronique).toContain("factures_format_electronique_valide");
  });

  it("crée les paramètres pays/formats par tenant sous RLS et GRANT lcd_app", () => {
    expect(electronique).toContain(
      'CREATE TABLE IF NOT EXISTS "parametres_facturation_electronique"',
    );
    expect(electronique).toContain("parametres_facturation_pays_valide");
    expect(electronique).toContain('"formats" <@ ARRAY[\'factur-x\', \'ubl\', \'cii\']::text[]');
    expect(electronique).toContain(
      'ALTER TABLE "parametres_facturation_electronique" ENABLE ROW LEVEL SECURITY',
    );
    expect(electronique).toContain("CREATE POLICY parametres_facturation_electronique_isolation");
    expect(electronique).toContain(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON "parametres_facturation_electronique" TO lcd_app',
    );
  });

  it("crée les factures entrantes idempotentes (empreinte unique) sous RLS", () => {
    expect(electronique).toContain('CREATE TABLE IF NOT EXISTS "factures_entrantes"');
    expect(electronique).toContain(
      'CREATE UNIQUE INDEX IF NOT EXISTS "factures_entrantes_tenant_empreinte_uq"',
    );
    expect(electronique).toContain("factures_entrantes_format_valide");
    expect(electronique).toContain("factures_entrantes_statut_valide");
    expect(electronique).toContain("factures_entrantes_montants_valides");
    expect(electronique).toContain('ALTER TABLE "factures_entrantes" ENABLE ROW LEVEL SECURITY');
    expect(electronique).toContain("CREATE POLICY factures_entrantes_isolation");
    expect(electronique).toContain(
      'GRANT SELECT, INSERT, UPDATE, DELETE ON "factures_entrantes" TO lcd_app',
    );
    expect(
      electronique.match(/current_setting\('app\.tenant_id', true\)/g),
    ).toHaveLength(4);
  });
});
